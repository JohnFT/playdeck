// Prepares John's character assets from design/original-illustrations/assets/john-character-sheet.png.
// The sheet has soft coloured halos; pixels below HALO alpha are dropped. Originals are never modified.
// Usage (repo root): node tools/asset-pipeline/extract-john.mjs
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'design/original-illustrations/assets/john-character-sheet.png');
const OUT = join(ROOT, 'apps/web/public/assets');
const LABEL_ALPHA = 200;
const HALO = 110;

const { data, info } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const { map, blobs } = label();
const byId = new Map(blobs.map((b) => [b.id, b]));
const manifest = [];

/** Rect crop keeping pixels of the given labels (or unlabeled edge pixels), halo removed. */
function crop(r, keep) {
  const buf = Buffer.alloc(r.w * r.h * 4);
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++) {
      const sx = r.x + x, sy = r.y + y;
      if (sx >= W || sy >= H) continue;
      const si = sy * W + sx, di = (y * r.w + x) * 4;
      const l = map[si];
      const a = data[si * 4 + 3];
      const own = l === 0 ? a >= HALO : keep.has(l);
      for (let c = 0; c < 3; c++) buf[di + c] = data[si * 4 + c];
      buf[di + 3] = own ? a : 0;
    }
  return sharp(buf, { raw: { width: r.w, height: r.h, channels: 4 } }).trim({ threshold: 1 });
}

const pad = (b, p = 6) => ({ x: Math.max(0, b.x - p), y: Math.max(0, b.y - p), w: b.w + 2 * p, h: b.h + 2 * p });
const ids = (...n) => new Set(n.map((i) => byId.get(i).label));

async function single(path, rect, keep, category, anchor = { x: 0.5, y: 0.5 }) {
  const out = join(OUT, path);
  mkdirSync(dirname(out), { recursive: true });
  const r = await crop(rect, keep).png({ compressionLevel: 9 }).toFile(out);
  record(path, r.width, r.height, category, anchor);
}

// ---------------- portraits & turnarounds ----------------
const big = byId.get(1);
await single('characters/john/portraits/duo.png', { x: big.x, y: big.y, w: big.w, h: 482 }, ids(1, 8, 9, 10, 11, 12, 13), 'character-portrait');
await single('characters/john/formal/portraits/front.png', { x: 30, y: 476, w: 112, h: 256 }, ids(1), 'character-portrait', { x: 0.5, y: 1 });
const turn = { formal: [33, 39, 36, 40], cowboy: [32, 34, 37, 38, 35] };
const tnames = { formal: ['side-right', 'three-quarter', 'back', 'side-left'], cowboy: ['front', 'side-right', 'three-quarter', 'back', 'side-left'] };
for (const outfit of ['formal', 'cowboy'])
  for (let i = 0; i < turn[outfit].length; i++)
    await single(`characters/john/${outfit}/portraits/${tnames[outfit][i]}.png`, pad(byId.get(turn[outfit][i])), ids(turn[outfit][i]), 'character-portrait', { x: 0.5, y: 1 });

// ---------------- expressions (left→right) ----------------
const EXPR = ['smile', 'happy', 'laugh', 'wink', 'surprised', 'thinking'];
const exprIds = { formal: [3, 2, 4, 6, 5, 7], cowboy: [16, 18, 14, 19, 15, 17] };
for (const outfit of ['formal', 'cowboy'])
  for (let i = 0; i < 6; i++) {
    const b = byId.get(exprIds[outfit][i]);
    await single(`characters/john/${outfit}/expressions/${EXPR[i]}.png`, pad(b, 2), ids(exprIds[outfit][i]), 'character-portrait');
  }

// ---------------- animation atlas (formal) ----------------
const anims = {
  walk: [31, 28, 29, 24, 22],
  run: [30, 26, 25, 27, 23],
  jump: [48, 46, 43, 45],
  interact: [47],
};
const frames = [];
for (const [name, list] of Object.entries(anims))
  for (let i = 0; i < list.length; i++) {
    const b = byId.get(list[i]);
    const { data: t, info: ti } = await crop(pad(b, 4), ids(list[i])).raw().toBuffer({ resolveWithObject: true });
    frames.push({ name: `${name}-${i + 1}`, anim: name, t, w: ti.width, h: ti.height });
  }
// idle = first walk frame standing pose is not neutral; use formal side-right turnaround scaled to walk height.
{
  const b = byId.get(33);
  const { data: t, info: ti } = await crop(pad(b, 4), ids(33)).resize({ height: 118 }).raw().toBuffer({ resolveWithObject: true });
  frames.push({ name: 'idle-1', anim: 'idle', t, w: ti.width, h: ti.height });
}
const fw = Math.max(...frames.map((f) => f.w)) + 4;
const fh = Math.max(...frames.map((f) => f.h)) + 4;
const atlasPath = 'characters/john/formal/sprites/john-formal.png';
mkdirSync(dirname(join(OUT, atlasPath)), { recursive: true });
await sharp({ create: { width: fw * frames.length, height: fh, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(frames.map((f, i) => ({ input: f.t, raw: { width: f.w, height: f.h, channels: 4 }, left: i * fw + Math.round((fw - f.w) / 2), top: fh - f.h - 2 })))
  .png({ compressionLevel: 9 })
  .toFile(join(OUT, atlasPath));
const animations = {};
for (const f of frames) (animations[f.anim] ??= []).push(f.name);
writeFileSync(
  join(OUT, atlasPath.replace('.png', '.json')),
  JSON.stringify(
    {
      frames: Object.fromEntries(frames.map((f, i) => [f.name, { frame: { x: i * fw, y: 0, w: fw, h: fh }, sourceSize: { w: fw, h: fh }, spriteSourceSize: { x: 0, y: 0, w: fw, h: fh }, anchor: { x: 0.5, y: 1 } }])),
      animations,
      meta: { image: 'john-formal.png', format: 'RGBA8888', size: { w: fw * frames.length, h: fh }, scale: '1' },
    },
    null,
    2,
  ),
);
record(atlasPath, fw * frames.length, fh, 'sprite-sheet', { x: 0.5, y: 1 }, frames.map((f) => f.name));

// ---------------- farm props & UI ----------------
const props = { 54: 'checkpoints/cattle-farm/landscape.png', 56: 'checkpoints/cattle-farm/props/fence.png', 49: 'checkpoints/cattle-farm/props/hay.png', 57: 'checkpoints/cattle-farm/props/crate.png', 52: 'checkpoints/cattle-farm/props/barrel.png', 51: 'checkpoints/cattle-farm/props/milk-can.png', 55: 'checkpoints/cattle-farm/props/rope.png', 53: 'checkpoints/cattle-farm/props/saddle.png', 50: 'checkpoints/cattle-farm/props/sign.png', 58: 'checkpoints/cattle-farm/props/rock.png', 64: 'checkpoints/cattle-farm/props/bush.png', 60: 'ui/icons/home-orange.png', 61: 'ui/icons/trophy.png', 62: 'ui/icons/players.png', 63: 'ui/icons/settings-orange.png', 59: 'ui/icons/play-green.png' };
for (const [id, path] of Object.entries(props)) await single(path, pad(byId.get(Number(id)), 3), ids(Number(id)), path.startsWith('ui') ? 'interface' : 'interactive-object');

writeFileSync(
  join(ROOT, 'packages/adventure-config/src/john-manifest.generated.ts'),
  `// GENERATED by tools/asset-pipeline/extract-john.mjs — do not edit by hand.
import type { AssetManifestEntry } from '@bla/game-models';

export const JOHN_MANIFEST: readonly AssetManifestEntry[] = ${JSON.stringify(manifest, null, 2)} as const;
`,
);
console.log(`prepared ${manifest.length} John assets`);

function record(path, width, height, category, anchor, frames = null) {
  manifest.push({
    id: path.replace(/\.(png|webp)$/, '').replaceAll('/', '.'), path: `/assets/${path}`, format: 'png', width, height, anchor, category,
    scene: path.startsWith('checkpoints/') ? path.split('/')[1] : 'shared', source: 'john-character-sheet', frames, priority: path.includes('cattle-farm') ? 'lazy' : 'critical', status: 'prepared',
  });
}

function label() {
  const m = new Int32Array(W * H);
  const out = [];
  let lab = 0;
  const bg = (i) => data[i * 4 + 3] < LABEL_ALPHA;
  for (let s = 0; s < W * H; s++) {
    if (bg(s) || m[s]) continue;
    lab++;
    let minX = W, minY = H, maxX = 0, maxY = 0, area = 0;
    const st = [s];
    m[s] = lab;
    while (st.length) {
      const i = st.pop(); area++;
      const x = i % W, y = (i / W) | 0;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx;
        if (!bg(n) && !m[n]) { m[n] = lab; st.push(n); }
      }
    }
    if (area >= 600) out.push({ label: lab, x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 });
  }
  out.sort((a, b) => a.y - b.y || a.x - b.x);
  return { map: m, blobs: out.map((b, i) => ({ id: i + 1, ...b })) };
}
