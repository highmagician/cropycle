#!/usr/bin/env node
/**
 * Cleans up expired or closed PR preview channels on Firebase Hosting and removes
 * stale preview domains from Firebase Auth authorizedDomains.
 *
 * Uses Node.js 22 built-in crypto + fetch (zero external dependencies).
 *
 * Env vars:
 *   FIREBASE_SERVICE_ACCOUNT  JSON string of the Firebase/GCP service account key
 *   FIREBASE_PROJECT_ID       Firebase project ID (default: "cropycle")
 *   FIREBASE_HOSTING_SITES    Comma-separated Hosting site IDs (default: "cropycle,cropycle-stg")
 *   PR_NUMBER                 Optional PR number when triggered by pull_request: closed
 *   DELETED_BRANCH            Optional branch name when triggered by delete event
 */

import crypto from 'node:crypto';

const PROJECT_ID = (process.env.FIREBASE_PROJECT_ID || 'cropycle').trim();
const SITES = (process.env.FIREBASE_HOSTING_SITES || 'cropycle,cropycle-stg')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const PR_NUMBER = (process.env.PR_NUMBER || '').trim();
const DELETED_BRANCH = (process.env.DELETED_BRANCH || '').trim();
const RAW_SA = process.env.FIREBASE_SERVICE_ACCOUNT || '';

if (!RAW_SA) {
  console.error('[cleanup] Missing FIREBASE_SERVICE_ACCOUNT secret.');
  process.exit(1);
}

const serviceAccount = JSON.parse(RAW_SA);

function base64Url(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function getAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/cloud-platform',
      aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  );
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const signature = base64Url(signer.sign(sa.private_key));
  const assertion = `${unsigned}.${signature}`;

  const res = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!res.ok) {
    throw new Error(`OAuth token exchange failed (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  return data.access_token;
}

async function apiFetch(url, token, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${options.method || 'GET'} ${url} failed (${res.status}): ${text}`);
  }
  if (res.status === 204) return null;
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

function sanitizeBranchPrefix(branch) {
  return branch
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 18);
}

function isPreviewChannelForEvent(channelId) {
  if (channelId === 'live') return false;
  if (PR_NUMBER && channelId.startsWith(`pr${PR_NUMBER}-`)) {
    return true;
  }
  if (DELETED_BRANCH) {
    const slug = sanitizeBranchPrefix(DELETED_BRANCH);
    if (slug && /^pr\d+-/.test(channelId) && channelId.includes(`-${slug}`)) {
      return true;
    }
  }
  return false;
}

function isPreviewAuthDomain(domain) {
  return SITES.some((site) => {
    const escaped = site.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^${escaped}--pr\\d+-.*\\.web\\.app$`, 'i').test(domain);
  });
}

async function main() {
  const token = await getAccessToken(serviceAccount);
  const activePreviewHosts = new Set();

  // 1. Delete matching preview channels & collect remaining active preview hostnames
  for (const site of SITES) {
    let data;
    try {
      data = await apiFetch(
        `https://firebasehosting.googleapis.com/v1beta1/sites/${encodeURIComponent(site)}/channels`,
        token,
      );
    } catch (err) {
      console.warn(`[cleanup] Skipping Hosting site "${site}": ${err.message}`);
      continue;
    }

    const channels = data?.channels || [];
    for (const ch of channels) {
      const channelId = String(ch.name || '').split('/').pop() || '';
      if (!channelId || channelId === 'live') continue;

      let host = '';
      try {
        host = ch.url ? new URL(ch.url).hostname : '';
      } catch {
        host = '';
      }

      if (isPreviewChannelForEvent(channelId)) {
        console.log(`[cleanup] Deleting Hosting preview channel: ${site}/${channelId} (${host})`);
        try {
          await apiFetch(
            `https://firebasehosting.googleapis.com/v1beta1/${ch.name}`,
            token,
            { method: 'DELETE' },
          );
        } catch (err) {
          console.warn(`[cleanup] Could not delete channel ${site}/${channelId}: ${err.message}`);
        }
        continue;
      }

      // Keep active non-expired preview channels in the allowlist
      const expireAt = ch.expireTime ? Date.parse(ch.expireTime) : Number.POSITIVE_INFINITY;
      if (host && expireAt > Date.now()) {
        activePreviewHosts.add(host.toLowerCase());
      }
    }
  }

  console.log(`[cleanup] Active preview hosts (${activePreviewHosts.size}):`, [...activePreviewHosts]);

  // 2. Sync Firebase Auth authorizedDomains — prune any preview domain with no active channel
  const configUrl = `https://identitytoolkit.googleapis.com/admin/v2/projects/${encodeURIComponent(PROJECT_ID)}/config`;
  const authConfig = await apiFetch(configUrl, token);
  const currentDomains = Array.isArray(authConfig?.authorizedDomains)
    ? authConfig.authorizedDomains
    : [];

  const removed = [];
  const nextDomains = currentDomains.filter((domain) => {
    const lower = String(domain).toLowerCase();
    if (!isPreviewAuthDomain(lower)) {
      return true; // Always preserve production, staging, localhost, and custom domains
    }
    if (activePreviewHosts.has(lower)) {
      return true; // Still backed by a live PR preview channel
    }
    removed.push(domain);
    return false;
  });

  if (removed.length === 0) {
    console.log('[cleanup] No stale preview domains found in Firebase Auth authorizedDomains.');
    return;
  }

  console.log(`[cleanup] Removing ${removed.length} stale preview domain(s) from Firebase Auth:`, removed);
  await apiFetch(`${configUrl}?updateMask=authorizedDomains`, token, {
    method: 'PATCH',
    body: JSON.stringify({ authorizedDomains: nextDomains }),
  });
  console.log(`[cleanup] Updated Firebase Auth authorizedDomains (${currentDomains.length} -> ${nextDomains.length}).`);
}

main().catch((err) => {
  console.error('[cleanup] Failed:', err);
  process.exit(1);
});
