import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { publicFiles } from './public-files.mjs';

const root = new URL('../', import.meta.url);
const configUrl = new URL('vercel.json', root);
const config = JSON.parse(readFileSync(configUrl, 'utf8'));
const matchingHeaders = config.headers.find((rule) => rule.source === '/(.*)')?.headers;
const csp = matchingHeaders?.find((header) => header.key === 'Content-Security-Policy');
if (!csp) throw new Error('Missing global Content-Security-Policy header.');
const allowedScripts = new Set();

for (const file of publicFiles.filter((file) => file.endsWith('.html'))) {
  const html = readFileSync(new URL(file, root), 'utf8').replace(/\r\n?/g, '\n');
  for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (/\bsrc\s*=/i.test(attributes)) {
      // Only the audited same-origin consent loader and Vercel Speed Insights may be loaded by URL,
      // in any quoting style; anything else fails the check.
      const match = attributes.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
      const src = match ? (match[1] ?? match[2] ?? match[3]) : undefined;
      if (!['/_vercel/speed-insights/script.js', '/analytics-consent.js'].includes(src)) throw new Error('Review external script policy in ' + file);
      continue;
    }
    // Keep embedded SEO structured data unchanged; its hash is harmless in script-src.
    allowedScripts.add("'sha256-" + createHash('sha256').update(body).digest('base64') + "'");
  }
}

const expectedScriptSrc = "script-src 'self' https://www.googletagmanager.com " + [...allowedScripts].sort().join(' ');
const policy = [
  "default-src 'none'",
  expectedScriptSrc,
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https://www.googletagmanager.com https://*.google-analytics.com",
  "connect-src 'self' https://uwcqgbzximpatignievp.supabase.co https://www.googletagmanager.com https://*.google-analytics.com https://*.google.com",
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
