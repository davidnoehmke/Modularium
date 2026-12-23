import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../', import.meta.url);

function pages(dir) {
  return readdirSync(new URL(dir, root), { withFileTypes: true })
    .filter(({ name }) => !name.startsWith('.') && name !== 'node_modules')
    .flatMap((entry) => {
      const { name } = entry;
      const file = join(dir, name);
      return entry.isDirectory() ? pages(file + '/') : name.endsWith('.html') ? [file] : [];
    });
}

const configUrl = new URL('vercel.json', root);
const config = JSON.parse(readFileSync(configUrl, 'utf8'));
const matchingHeaders = config.headers.find((rule) => rule.source === '/(.*)')?.headers;
const csp = matchingHeaders?.find((header) => header.key === 'Content-Security-Policy');
if (!csp) throw new Error('Missing global Content-Security-Policy header.');
const allowedScripts = new Set();

for (const file of pages('./')) {
  const html = readFileSync(new URL(file, root), 'utf8').replace(/\r\n?/g, '\n');
  for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (/\bsrc\s*=/i.test(attributes)) throw new Error('Review external script policy in ' + file);
    // Keep embedded SEO structured data unchanged; its hash is harmless in script-src.
    allowedScripts.add("'sha256-" + createHash('sha256').update(body).digest('base64') + "'");
  }
}

const expectedScriptSrc = 'script-src ' + [...allowedScripts].sort().join(' ');
const policy = [
  "default-src 'none'",
  expectedScriptSrc,
  "script-src-attr 'none'",
  "style-src 'unsafe-inline'",
  "img-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

if (process.argv.includes('--update')) {
  csp.value = policy;
  writeFileSync(configUrl, JSON.stringify(config, null, 2) + '\n');
} else if (csp.value !== policy) {
  throw new Error('Review changed inline scripts and run node scripts/check-security-headers.mjs --update.');
}

for (const [key, value] of Object.entries({
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
})) {
  if (!matchingHeaders.some((header) => header.key === key && header.value === value)) {
    throw new Error('Missing or incorrect ' + key + ' header.');
  }
}
console.log('Verified security headers and ' + allowedScripts.size + ' script hashes.');
