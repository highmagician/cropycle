import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(apiRoot, '..', '..');
const apiDistDir = path.join(apiRoot, 'dist', 'api');

const HOSTING_API = 'https://firebasehosting.googleapis.com/v1beta1';
const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const HOSTING_SCOPE = 'https://www.googleapis.com/auth/firebase.hosting';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key.startsWith('--')) {
      args[key.slice(2)] = argv[i + 1];
      i++;
    }
  }
  return args;
}

function resolveSiteId({ site, target }) {
  if (site) return site;
  if (target === 'stg' && process.env.FIREBASE_STG_SITE) {
    return process.env.FIREBASE_STG_SITE;
  }

  const rcPath = path.join(repoRoot, '.firebaserc');
  const rc = JSON.parse(fs.readFileSync(rcPath, 'utf8'));
  const projectId = process.env.FIREBASE_PROJECT_ID || rc.projects?.default || 'cropycle';
  const resolvedTarget = target || process.env.FIREBASE_HOSTING_TARGET || 'stg';
  const sites = rc.targets?.[projectId]?.hosting?.[resolvedTarget];
  if (!Array.isArray(sites) || sites.length === 0) {
    throw new Error(
      `Could not resolve Firebase Hosting site for project="${projectId}" target="${resolvedTarget}" from .firebaserc`,
    );
  }
  return sites[0];
}

function loadServiceAccount() {
  const inline = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (inline) {
    return JSON.parse(inline);
  }
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (credPath && fs.existsSync(credPath)) {
    return JSON.parse(fs.readFileSync(credPath, 'utf8'));
  }
  throw new Error(
    'Missing credentials: set FIREBASE_SERVICE_ACCOUNT (JSON) or GOOGLE_APPLICATION_CREDENTIALS (file path).',
  );
}

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: HOSTING_SCOPE,
      aud: sa.token_uri || OAUTH_TOKEN_URL,
      iat: now,
      exp: now + 3600,
    }),
  );

  const unsigned = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const signature = base64Url(signer.sign(sa.private_key));

  const res = await fetch(sa.token_uri || OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
  });

  if (!res.ok) {
    throw new Error(`OAuth token exchange failed (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  return data.access_token;
}

async function apiJson(url, token, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Firebase Hosting API error (${res.status}) on ${url}: ${text}`);
  }
  return text ? JSON.parse(text) : {};
}

function collectFiles(dir, prefix = '/api') {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const webPath = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, webPath));
    } else if (entry.isFile()) {
      const gzipped = zlib.gzipSync(fs.readFileSync(full));
      const hash = crypto.createHash('sha256').update(gzipped).digest('hex');
      results.push({ webPath, gzipped, hash });
    }
  }
  return results;
}

async function waitForOperation(operationName, token) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const op = await apiJson(`${HOSTING_API}/${operationName}`, token);
    if (op.done) {
      if (op.error) {
        throw new Error(`Firebase Hosting operation failed: ${JSON.stringify(op.error)}`);
      }
      return op.response;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Timed out waiting for operation ${operationName}`);
}

async function deploy() {
  if (!fs.existsSync(apiDistDir)) {
    throw new Error(`Missing build output at ${apiDistDir}. Run "npm run build" first.`);
  }

  const args = parseArgs(process.argv.slice(2));
  const siteId = resolveSiteId(args);
  const sa = loadServiceAccount();
  const token = await getAccessToken(sa);

  console.log(`Deploying /api/** to Firebase Hosting site "${siteId}"...`);

  // 1. Find the currently live version so we preserve all frontend files outside /api/**
  const releasesResp = await apiJson(`${HOSTING_API}/sites/${siteId}/releases?pageSize=1`, token);
  const currentVersionName = releasesResp.releases?.[0]?.version?.name;

  let newVersionName;
  if (currentVersionName) {
    console.log(`Cloning live version ${currentVersionName} (excluding ^/api/.*)...`);
    const cloneOp = await apiJson(`${HOSTING_API}/sites/${siteId}/versions:clone`, token, {
      method: 'POST',
      body: JSON.stringify({
        sourceVersion: currentVersionName,
        finalize: false,
        exclude: { regexes: ['^/api/.*'] },
      }),
    });
    const cloned = cloneOp.done ? cloneOp.response : await waitForOperation(cloneOp.name, token);
    newVersionName = cloned.name;
  } else {
    console.log('No live version found yet — creating initial Hosting version...');
    const created = await apiJson(`${HOSTING_API}/sites/${siteId}/versions`, token, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    newVersionName = created.name;
  }

  // 2. Populate new /api/** files
  const files = collectFiles(apiDistDir, '/api');
  const fileMap = Object.fromEntries(files.map((f) => [f.webPath, f.hash]));
  const byHash = new Map(files.map((f) => [f.hash, f]));

  const populateResp = await apiJson(`${HOSTING_API}/${newVersionName}:populateFiles`, token, {
    method: 'POST',
    body: JSON.stringify({ files: fileMap }),
  });

  const requiredHashes = populateResp.uploadRequiredHashes ?? [];
  console.log(
    `Populated ${files.length} files (${requiredHashes.length} require upload)...`,
  );

  // 3. Upload changed/new gzipped files
  for (const hash of requiredHashes) {
    const file = byHash.get(hash);
    if (!file) continue;
    const uploadRes = await fetch(`${populateResp.uploadUrl}/${hash}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/octet-stream',
      },
      body: file.gzipped,
    });
    if (!uploadRes.ok) {
      throw new Error(
        `Failed uploading ${file.webPath} (${uploadRes.status}): ${await uploadRes.text()}`,
      );
    }
  }

  // 4. Finalize the version
  await apiJson(`${HOSTING_API}/${newVersionName}?updateMask=status`, token, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'FINALIZED' }),
  });

  // 5. Release to live channel
  const commitSha = process.env.GITHUB_SHA ? ` (${process.env.GITHUB_SHA.slice(0, 7)})` : '';
  const release = await apiJson(
    `${HOSTING_API}/sites/${siteId}/releases?versionName=${encodeURIComponent(newVersionName)}`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        message: `Deploy game-api static content (/api)${commitSha}`,
      }),
    },
  );

  console.log(`Released ${release.name} -> https://${siteId}.web.app/api/v1/content/bundle.json`);
}

deploy().catch((err) => {
  console.error(err);
  process.exit(1);
});
