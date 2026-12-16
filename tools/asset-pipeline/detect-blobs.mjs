// Detects individual graphical elements on a composite sheet with a light background.
// Usage: node detect-blobs.mjs <sheet.png> <out-dir> [minArea]
// Writes <name>.blobs.json and <name>.blobs.png (numbered overlay) to out-dir.
// Never modifies the source image.
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [, , src, outDir, minAreaArg] = process.argv;
if (!src || !outDir) {
  console.error('usage: node detect-blobs.mjs <sheet.png> <out-dir> [minArea]');
  process.exit(1);
}
const minArea = Number(minAreaArg ?? 400);
mkdirSync(outDir, { recursive: true });

const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;
const bg = hasAlpha(data) ? alphaMask(data, W, H) : backgroundMask(data, W, H);
const blobs = components(bg, W, H, minArea);

const name = basename(src).replace(/\.\w+$/, '');
writeFileSync(join(outDir, `${name}.blobs.json`), JSON.stringify({ src, width: W, height: H, blobs }, null, 2));

const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${blobs
  .map(
    (b) =>
      `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="none" stroke="red" stroke-width="2"/>` +
      `<text x="${b.x + 2}" y="${b.y + 14}" font-size="14" font-family="Arial" fill="red" stroke="white" stroke-width="3" paint-order="stroke">${b.id}</text>`,
  )
  .join('')}</svg>`;
await sharp(src).composite([{ input: Buffer.from(svg) }]).png().toFile(join(outDir, `${name}.blobs.png`));
console.log(`${blobs.length} blobs -> ${outDir}`);

function hasAlpha(px) {
  let t = 0;
  for (let i = 3; i < px.length; i += 4 * 97) if (px[i] < 40) t++;
  return t > 50;
}

/** Pixels with low alpha are background (sheet already exported with transparency). */
function alphaMask(px, w, h, threshold = Number(process.env.ALPHA ?? 48)) {
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) mask[i] = px[i * 4 + 3] < threshold ? 1 : 0;
  return mask;
}

/** Near-white, low-saturation pixels connected to the image border are background. */
export function backgroundMask(px, w, h, threshold = 232) {
  const isLight = (i) => {
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
    return r > threshold && g > threshold && b > threshold && Math.max(r, g, b) - Math.min(r, g, b) < 22;
  };
  const mask = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop();
    if (mask[i] || !isLight(i)) continue;
    mask[i] = 1;
    const x = i % w, y = (i / w) | 0;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - w);
    if (y < h - 1) stack.push(i + w);
  }
  return mask;
}

function components(bgMask, w, h, min) {
  const label = new Int32Array(w * h);
  const out = [];
  let id = 0;
  for (let s = 0; s < w * h; s++) {
    if (bgMask[s] || label[s]) continue;
    id++;
    let minX = w, minY = h, maxX = 0, maxY = 0, area = 0;
    const stack = [s];
    label[s] = id;
    while (stack.length) {
      const i = stack.pop();
      area++;
      const x = i % w, y = (i / w) | 0;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const n = ny * w + nx;
          if (!bgMask[n] && !label[n]) {
            label[n] = id;
            stack.push(n);
          }
        }
    }
    if (area >= min) out.push({ x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, area });
  }
  out.sort((a, b) => a.y - b.y || a.x - b.x);
  return out.map((b, i) => ({ id: i + 1, ...b }));
}
