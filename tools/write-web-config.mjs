// Writes <outDir>/config.js for a static deploy (Vercel): points the live mode at the hosted API.
//   PLAYDECK_API_URL=https://playdeck-api.onrender.com node tools/write-web-config.mjs apps/web/dist/web/browser
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? 'dist/web/browser';
const api = (process.env.PLAYDECK_API_URL ?? '').trim().replace(/\/$/, '');
writeFileSync(
  join(out, 'config.js'),
  api ? `window.BLA_API_URL = ${JSON.stringify(api)};\n` : '// No PLAYDECK_API_URL set: practice mode only (live mode needs the API).\n',
);
console.log(api ? `config.js → live API at ${api}` : 'config.js → no live API configured (practice mode only)');
