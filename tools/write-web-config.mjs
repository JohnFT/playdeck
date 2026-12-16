// Writes <outDir>/config.js (live API URL) and _redirects (SPA fallback) for a static deploy (Vercel, Cloudflare Pages, Netlify).
//   PLAYDECK_API_URL=https://playdeck-api.onrender.com node tools/write-web-config.mjs apps/web/dist/web/browser
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? 'dist/web/browser';
const raw = (process.env.PLAYDECK_API_URL ?? '').trim().replace(/\/$/, '');
// Render passes a bare host name (playdeck-api.onrender.com): assume https.
const api = raw && !/^https?:\/\//.test(raw) ? `https://${raw}` : raw;
writeFileSync(
  join(out, 'config.js'),
  api ? `window.BLA_API_URL = ${JSON.stringify(api)};\n` : '// No PLAYDECK_API_URL set: practice mode only (live mode needs the API).\n',
);
// SPA fallback for Cloudflare Pages / Netlify (Vercel uses vercel.json): deep links like /play/<id> load the app shell.
writeFileSync(join(out, '_redirects'), '/play/*  /index.csr.html  200\n/host/*  /index.csr.html  200\n/join/*  /index.csr.html  200\n/results/*  /index.csr.html  200\n');
console.log(api ? `config.js → live API at ${api}` : 'config.js → no live API configured (practice mode only)');
