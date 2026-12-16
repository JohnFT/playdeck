// Cowboy John walk cycle + mini-game props.
//  - design/assets/john-cowboy-walk.png: 5 side-view frames (1 = standing, 2–5 = walk cycle), facing right.
//    Packed like the formal atlas (characters/john/formal/sprites/john-formal.{png,json}) with the same
//    animation names so the renderer can swap outfits: walk, run, jump, interact, idle.
//  - design/assets/minigame-props.png: cow at the gate, passport booklet with stamps, golf ball on grass.
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = join(ROOT, 'apps/web/public/assets');
const manifest = [];
const record = (path, width, height, category, anchor, frames = null) =>
  manifest.push({
    id: path.replace(/\.png$/, '').replaceAll('/', '.'), path: `/assets/${path}`, format: 'png', width, height, anchor, category,
    scene: path.startsWith('checkpoints/') ? path.split('/')[1] : 'shared', source: 'extras', frames, priority: 'lazy', status: 'prepared',
  });

// ---------------------------------------------------------------- cowboy atlas
// Rects from detect-blobs.mjs (ALPHA=60). Frames are scaled together so John keeps one size.
const WALK_SRC = join(ROOT, 'design/assets/john-cowboy-walk.png');
const WALK = [
  [108, 16, 251, 691],
  [526, 16, 272, 679],
  [883, 16, 374, 673],
  [1347, 16, 293, 676],
  [1808, 17, 254, 681],
];
/** Formal frames are ~127px tall without a hat; the hat adds a little. */
const SCALE = 126 / 691;
const tiles = [];
for (const [x, y, w, h] of WALK) {
  const { data, info } = await sharp(WALK_SRC)
    .extract({ left: x - 3, top: y - 3, width: w + 6, height: h + 6 })
    .resize({ height: Math.round((h + 6) * SCALE) })
    .raw()
    .toBuffer({ resolveWithObject: true });
  tiles.push({ t: data, w: info.width, h: info.height });
}
// standing = frame 1; walk cycle = 2–5; run reuses the cycle (played faster); jump/interact = standing.
const anims = { walk: [1, 2, 3, 4], run: [1, 2, 3, 4], jump: [0, 0, 0, 0], interact: [0], idle: [0] };
const frames = Object.entries(anims).flatMap(([anim, list]) => list.map((k, i) => ({ name: `${anim}-${i + 1}`, anim, ...tiles[k] })));
const fw = Math.max(...tiles.map((f) => f.w)) + 4;
const fh = Math.max(...tiles.map((f) => f.h)) + 4;
const atlas = 'characters/john/cowboy/sprites/john-cowboy.png';
mkdirSync(dirname(join(OUT, atlas)), { recursive: true });
await sharp({ create: { width: fw * frames.length, height: fh, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(frames.map((f, i) => ({ input: f.t, raw: { width: f.w, height: f.h, channels: 4 }, left: i * fw + Math.round((fw - f.w) / 2), top: fh - f.h - 2 })))
  .png({ compressionLevel: 9 })
  .toFile(join(OUT, atlas));
const animations = {};
for (const f of frames) (animations[f.anim] ??= []).push(f.name);
writeFileSync(
  join(OUT, atlas.replace('.png', '.json')),
  JSON.stringify({
    frames: Object.fromEntries(frames.map((f, i) => [f.name, { frame: { x: i * fw, y: 0, w: fw, h: fh }, sourceSize: { w: fw, h: fh }, spriteSourceSize: { x: 0, y: 0, w: fw, h: fh }, anchor: { x: 0.5, y: 1 } }])),
    animations,
    meta: { image: 'john-cowboy.png', format: 'RGBA8888', size: { w: fw * frames.length, h: fh }, scale: '1' },
  }),
);
record(atlas, fw * frames.length, fh, 'sprite-sheet', { x: 0.5, y: 1 }, frames.map((f) => f.name));

// ---------------------------------------------------------------- mini-game props
const PROPS_SRC = join(ROOT, 'design/assets/minigame-props.png');
const PROPS = [
  ['checkpoints/cattle-farm/props/cow.png', 31, 67, 889, 586],
  ['checkpoints/european-adventure/props/passport-book.png', 916, 49, 775, 568],
  ['checkpoints/golf-club/props/golf-ball.png', 1725, 201, 404, 332],
];
for (const [path, x, y, w, h] of PROPS) {
  const file = join(OUT, path);
  mkdirSync(dirname(file), { recursive: true });
  const info = await sharp(PROPS_SRC)
    .extract({ left: x - 3, top: y - 3, width: w + 6, height: h + 6 })
    .resize({ width: Math.min(400, w + 6), withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toFile(file);
  record(path, info.width, info.height, 'interactive-object', { x: 0.5, y: 1 });
}

// ---------------------------------------------------------------- presenter portraits @2x
// John's portraits come from a small character sheet (~240px tall) but are shown ~430px tall in the
// close-ups. Clean the crop first (white fringe from the sheet, bits of the neighbouring figure), then
// pre-upscale with Lanczos, which looks cleaner than the browser's bilinear filter.
// Sources are the 1× crops written by extract-john.mjs (`npm run assets` re-runs it first).
for (const outfit of ['formal', 'cowboy']) {
  const path = `characters/john/${outfit}/portraits/front.png`;
  const { data, info } = await sharp(join(OUT, path)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.height > 400) continue; // already processed
  const { width: w, height: h } = info;
  // 1. Un-matte the white sheet background from semi-transparent edge pixels, drop the faint ones.
  for (let i = 0; i < w * h; i++) {
    const a = data[i * 4 + 3] / 255;
    if (a < 0.45) {
      data[i * 4 + 3] = 0;
      continue;
    }
    if (a < 1) for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.max(0, Math.min(255, Math.round((data[i * 4 + c] - (1 - a) * 255) / a)));
  }
  // The crops touch the label row of the sheet above; clear the top edge so it can't bridge to the figure.
  if (outfit === 'cowboy') for (let i = 0; i < w * 3; i++) data[i * 4 + 3] = 0; // formal hair reaches the top: keep it
  if (outfit === 'formal') {
    // The duo portrait's arm overlaps the top of this crop (sheet y 476–496). Above the shoulders keep
    // only the head: dark hair pixels near the top, then the head's column range.
    for (let y = 0; y < 22; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const lum = 0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2];
        const inHead = x >= 38 && x <= 86;
        if (!inHead || (y < 10 && lum > 110)) data[i * 4 + 3] = 0;
      }
  }
  // 2. Keep only the largest connected figure (drops pieces of the neighbouring turnaround).
  const lab = new Int32Array(w * h);
  const sizes = [0];
  for (let s0 = 0; s0 < w * h; s0++) {
    if (lab[s0] || data[s0 * 4 + 3] === 0) continue;
    const id = sizes.length;
    let n = 0;
    const st = [s0];
    lab[s0] = id;
    while (st.length) {
      const i = st.pop();
      n++;
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= w * h || lab[j] || data[j * 4 + 3] === 0) continue;
        lab[j] = id;
        st.push(j);
      }
    }
    sizes.push(n);
  }
  const main = sizes.indexOf(Math.max(...sizes));
  for (let i = 0; i < w * h; i++) if (lab[i] !== main) data[i * 4 + 3] = 0;
  // 3. Upscale ×2.
  const buf = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .trim({ threshold: 1 })
    .resize({ height: h * 2, kernel: 'lanczos3' })
    .png({ compressionLevel: 9 })
    .toBuffer();
  writeFileSync(join(OUT, path), buf);
  const m = await sharp(buf).metadata();
  record(path, m.width, m.height, 'character-portrait', { x: 0.5, y: 1 });
}

writeFileSync(
  join(ROOT, 'packages/adventure-config/src/extras-manifest.generated.ts'),
  `// Generated by tools/asset-pipeline/extract-extras.mjs — do not edit.
import type { AssetManifestEntry } from '@bla/game-models';

export const EXTRAS_MANIFEST: readonly AssetManifestEntry[] = ${JSON.stringify(manifest, null, 2)} as const;
`,
);
console.log(`prepared cowboy atlas (${frames.length} frames) and ${PROPS.length} mini-game props`);
