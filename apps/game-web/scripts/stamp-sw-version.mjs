import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const distDir = resolve(process.cwd(), 'dist/game-web/browser');
const swPath = resolve(distDir, 'sw.js');

if (!existsSync(swPath)) {
  console.warn('[stamp-sw-version] dist/game-web/browser/sw.js not found, skipping.');
  process.exit(0);
}

const swSource = readFileSync(swPath, 'utf8');

function computeVersion() {
  if (process.env.SW_VERSION?.trim()) {
    return process.env.SW_VERSION.trim();
  }

  // Hash index.html (which embeds all hashed JS/CSS chunk filenames), manifest, and sw.js
  const hash = createHash('sha256');
  hash.update(swSource);
  for (const rel of ['index.html', 'manifest.webmanifest']) {
    const filePath = resolve(distDir, rel);
    if (existsSync(filePath)) {
      hash.update(readFileSync(filePath));
    }
  }
  const contentHash = hash.digest('hex').slice(0, 8);
  const ciSha = process.env.GITHUB_SHA?.slice(0, 7);

  return ciSha ? `${ciSha}-${contentHash}` : contentHash;
}

const version = computeVersion();
const placeholder = '__SW_VERSION__';

if (!swSource.includes(placeholder)) {
  console.warn(`[stamp-sw-version] Placeholder "${placeholder}" not found in sw.js.`);
  process.exit(0);
}

const stamped = swSource.replaceAll(placeholder, version);
writeFileSync(swPath, stamped, 'utf8');
console.log(`[stamp-sw-version] Stamped dist/game-web/browser/sw.js -> cropycle-pwa-${version}`);
