// Non-destructive asset preparation pipeline.
// Reads originals from design/original-illustrations, writes prepared assets to
// apps/web/public/assets and a typed manifest to packages/adventure-config/src/asset-manifest.generated.ts.
// Usage: node tools/asset-pipeline/extract.mjs   (run from repo root)
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'design/original-illustrations');
const OUT = join(ROOT, 'apps/web/public/assets');
const SHEET = join(SRC, 'assets/asset-sheet.png');
const manifest = [];

// ---------- 1. Composite asset sheet (already transparent) ----------
const { data, info } = await sharp(SHEET).raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const labels = label(data, W, H);

/** blob id (from detect-blobs, sorted by y,x) -> output. clip restricts the region. */
const cut = [
  // path pieces & nodes
  [7, 'worlds/bucket-list/paths/path-straight.png', 'path'],
  [3, 'worlds/bucket-list/paths/path-curve-small.png', 'path'],
  [5, 'worlds/bucket-list/paths/path-curve-u.png', 'path'],
  [9, 'worlds/bucket-list/paths/path-s.png', 'path'],
  [10, 'worlds/bucket-list/paths/path-curve-large.png', 'path'],
  [17, 'ui/indicators/node-empty.png', 'interface'],
  [13, 'ui/indicators/node-active.png', 'interface'],
  [14, 'ui/indicators/node-completed.png', 'interface'],
  // stations (landmarks)
  [23, 'checkpoints/tech-company/station.png', 'landmark', { y0: 394 }],
  [27, 'checkpoints/english-academy/station.png', 'landmark'],
  [28, 'checkpoints/golf-club/station.png', 'landmark'],
  [25, 'checkpoints/music-studio/station.png', 'landmark'],
  [26, 'checkpoints/summer-house/station.png', 'landmark'],
  [24, 'checkpoints/cattle-farm/station.png', 'landmark'],
  [22, 'checkpoints/european-adventure/station.png', 'landmark'],
  // nature
  [29, 'worlds/bucket-list/foreground/tree-large.png', 'interactive-object'],
  [30, 'worlds/bucket-list/foreground/tree.png', 'interactive-object'],
  [31, 'worlds/bucket-list/foreground/palm.png', 'interactive-object'],
  [34, 'worlds/bucket-list/foreground/bush-rock.png', 'interactive-object'],
  [35, 'worlds/bucket-list/foreground/flowers-pink.png', 'interactive-object'],
  [38, 'worlds/bucket-list/foreground/flower-red.png', 'interactive-object'],
  [37, 'worlds/bucket-list/foreground/flower-yellow.png', 'interactive-object'],
  [40, 'worlds/bucket-list/foreground/grass.png', 'interactive-object'],
  [39, 'worlds/bucket-list/foreground/fence.png', 'interactive-object'],
  [32, 'worlds/bucket-list/foreground/wooden-sign.png', 'interface'],
  [36, 'worlds/bucket-list/foreground/rocks.png', 'interactive-object'],
  [33, 'worlds/bucket-list/foreground/waterfall.png', 'interactive-object'],
  // characters
  [45, 'characters/explorer/portraits/idle.png', 'character-portrait'],
  [44, 'characters/explorer/expressions/celebrate.png', 'character-portrait'],
  [53, 'characters/companions/dog.png', 'character-portrait'],
  // game elements & rewards
  [49, 'rewards/trophy-flags.png', 'reward'],
  [56, 'rewards/treasure-chest.png', 'reward'],
  [57, 'rewards/star.png', 'reward'],
  [54, 'rewards/coin.png', 'reward'],
  [58, 'rewards/gem.png', 'reward'],
  [65, 'clues/scroll.png', 'interactive-object'],
  [64, 'clues/compass.png', 'interactive-object'],
  [63, 'clues/flag.png', 'interactive-object'],
  // indicators
  [51, 'ui/indicators/check.png', 'interface'],
  [48, 'ui/indicators/lock.png', 'interface'],
  [47, 'ui/indicators/question.png', 'interface'],
  [46, 'ui/indicators/star-badge.png', 'reward'],
  [50, 'ui/indicators/shield-blue.png', 'reward'],
  [52, 'ui/indicators/shield-green.png', 'reward'],
  [55, 'ui/indicators/shield-red.png', 'reward'],
  // panels & buttons
  [77, 'ui/parchment/parchment-panel.png', 'interface'],
  [81, 'ui/panels/wood-panel.png', 'interface'],
  [80, 'ui/parchment/parchment-card.png', 'interface'],
  [97, 'ui/panels/wood-plank.png', 'interface'],
  [78, 'ui/buttons/btn-yellow.png', 'interface'],
  [79, 'ui/buttons/btn-purple.png', 'interface'],
  [82, 'ui/buttons/btn-green.png', 'interface'],
  [83, 'ui/buttons/btn-gray.png', 'interface'],
  [94, 'ui/icons/play.png', 'interface'],
  [91, 'ui/icons/pause.png', 'interface'],
  [95, 'ui/icons/forward.png', 'interface'],
  [92, 'ui/icons/settings.png', 'interface'],
  [93, 'ui/icons/home.png', 'interface'],
  [76, 'ui/indicators/timer.png', 'interface'],
  [96, 'ui/indicators/progress-bar.png', 'interface'],
  // participant avatars (left to right)
  [73, 'characters/participants/avatar-01.png', 'character-portrait'],
  [74, 'characters/participants/avatar-02.png', 'character-portrait'],
  [75, 'characters/participants/avatar-03.png', 'character-portrait'],
  [71, 'characters/participants/avatar-04.png', 'character-portrait'],
  [70, 'characters/participants/avatar-05.png', 'character-portrait'],
  [72, 'characters/participants/avatar-06.png', 'character-portrait'],
  // effects
  [90, 'ui/effects/burst.png', 'interface'],
  [88, 'ui/effects/sparkle.png', 'interface'],
  [87, 'ui/effects/confetti.png', 'interface'],
  [85, 'ui/effects/firework-blue.png', 'interface'],
  [86, 'ui/effects/firework-pink.png', 'interface'],
  [89, 'ui/effects/glow-ring.png', 'interface'],
];

const blobs = new Map(labels.blobs.map((b) => [b.id, b]));
for (const [id, path, category, clip] of cut) {
  const b = blobs.get(id);
  if (!b) throw new Error(`blob ${id} not found — re-run detect-blobs and update the map`);
  const y0 = Math.max(b.y, clip?.y0 ?? 0);
  await writeMasked(path, { x: b.x, y: y0, w: b.w, h: b.y + b.h - y0 }, new Set([b.label]), category, `asset-sheet#${id}`);
}

// Parallax strips: split by measured row gaps (see docs/ASSET_PREPARATION.md)
const strips = [
  ['worlds/bucket-list/sky/sky.png', 38, 93],
  ['worlds/bucket-list/mountains/mountains.png', 105, 144],
  ['worlds/bucket-list/forests/hills.png', 145, 185],
  ['worlds/bucket-list/terrain/islands.png', 186, 236],
  ['worlds/bucket-list/terrain/water.png', 239, 292],
  ['worlds/bucket-list/foreground/vegetation.png', 293, 352],
];
for (const [path, y0, y1] of strips) {
  await writeMasked(path, { x: 124, y: y0, w: 842, h: y1 - y0 + 1 }, null, 'parallax-layer', 'asset-sheet#parallax-strip');
}

// Walk cycle: normalized frames with shared bottom-center anchor + atlas
await buildWalkAtlas([45, 59, 61, 62, 60]);

// ---------- 2. Full illustrations -> optimized WebP (originals untouched) ----------
const scenes = [
  ['maps/bucket-list-02.png', 'worlds/bucket-list/maps/world-panorama.webp', 'parallax-background'],
  ['maps/bucket-list-hints.png', 'worlds/bucket-list/maps/overview-hints.webp', 'composite-illustration'],
  ['maps/bucket-list-01.png', 'worlds/bucket-list/maps/overview.webp', 'composite-illustration'],
  ['checkpoints/english-academy-clean.png', 'checkpoints/english-academy/scene.webp', 'composite-illustration'],
  ['checkpoints/tech-company.png', 'checkpoints/tech-company/scene.webp', 'composite-illustration'],
  ['checkpoints/golf-club.png', 'checkpoints/golf-club/scene.webp', 'composite-illustration'],
  ['checkpoints/music-studio.png', 'checkpoints/music-studio/scene.webp', 'composite-illustration'],
  ['checkpoints/summer-house.png', 'checkpoints/summer-house/scene.webp', 'composite-illustration'],
  ['checkpoints/cattle-farm.png', 'checkpoints/cattle-farm/scene.webp', 'composite-illustration'],
  ['backgrounds/arena-landscape.png', 'checkpoints/millionaire-arena/approach.webp', 'composite-illustration'],
  ['backgrounds/panorama-01.png', 'worlds/bucket-list/maps/panorama-path.webp', 'parallax-background'],
];
for (const [src, dst, category] of scenes) {
  const out = join(OUT, dst);
  mkdirSync(dirname(out), { recursive: true });
  const r = await sharp(join(SRC, src)).webp({ quality: 95, smartSubsample: true }).toFile(out); // big screens: keep detail
  record(dst, r.width, r.height, category, src, { x: 0, y: 0 });
}

// ---------- 3. Manifest ----------
const ts = `// GENERATED by tools/asset-pipeline/extract.mjs — do not edit by hand.
import type { AssetManifestEntry } from '@bla/game-models';

export const ASSET_MANIFEST: readonly AssetManifestEntry[] = ${JSON.stringify(manifest, null, 2)} as const;
`;
const mf = join(ROOT, 'packages/adventure-config/src/asset-manifest.generated.ts');
mkdirSync(dirname(mf), { recursive: true });
writeFileSync(mf, ts);
console.log(`prepared ${manifest.length} assets`);

// ---------- helpers ----------
async function writeMasked(path, r, keep, category, source) {
  const buf = Buffer.alloc(r.w * r.h * 4);
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++) {
      const si = ((r.y + y) * W + (r.x + x)), di = (y * r.w + x) * 4;
      const l = labels.map[si];
      const own = keep === null || l === 0 || keep.has(l);
      buf[di] = data[si * 4]; buf[di + 1] = data[si * 4 + 1]; buf[di + 2] = data[si * 4 + 2];
      buf[di + 3] = own ? data[si * 4 + 3] : 0;
    }
  const out = join(OUT, path);
  mkdirSync(dirname(out), { recursive: true });
  const res = await sharp(buf, { raw: { width: r.w, height: r.h, channels: 4 } }).trim({ threshold: 1 }).png({ compressionLevel: 9 }).toFile(out);
  record(path, res.width, res.height, category, source, { x: 0.5, y: 0.5 });
}

async function buildWalkAtlas(ids) {
  const frames = [];
  for (const id of ids) {
    const b = blobs.get(id);
    const buf = Buffer.alloc(b.w * b.h * 4);
    for (let y = 0; y < b.h; y++)
      for (let x = 0; x < b.w; x++) {
        const si = (b.y + y) * W + (b.x + x), di = (y * b.w + x) * 4;
        const own = labels.map[si] === 0 || labels.map[si] === b.label;
        for (let c = 0; c < 3; c++) buf[di + c] = data[si * 4 + c];
        buf[di + 3] = own ? data[si * 4 + 3] : 0;
      }
    const { data: t, info: ti } = await sharp(buf, { raw: { width: b.w, height: b.h, channels: 4 } }).trim({ threshold: 1 }).raw().toBuffer({ resolveWithObject: true });
    frames.push({ t, w: ti.width, h: ti.height });
  }
  const fw = Math.max(...frames.map((f) => f.w)) + 4, fh = Math.max(...frames.map((f) => f.h)) + 4;
  const names = ['idle', 'walk-1', 'walk-2', 'walk-3', 'walk-4'];
  const composites = frames.map((f, i) => ({
    input: f.t, raw: { width: f.w, height: f.h, channels: 4 },
    left: i * fw + Math.round((fw - f.w) / 2), top: fh - f.h - 2,
  }));
  const path = 'characters/explorer/sprites/explorer.png';
  const out = join(OUT, path);
  mkdirSync(dirname(out), { recursive: true });
  await sharp({ create: { width: fw * frames.length, height: fh, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(composites).png({ compressionLevel: 9 }).toFile(out);
  const atlas = {
    frames: Object.fromEntries(names.map((n, i) => [n, {
      frame: { x: i * fw, y: 0, w: fw, h: fh }, sourceSize: { w: fw, h: fh },
      spriteSourceSize: { x: 0, y: 0, w: fw, h: fh }, anchor: { x: 0.5, y: 1 },
    }])),
    animations: { idle: ['idle'], walk: ['walk-1', 'walk-2', 'walk-3', 'walk-4'] },
    meta: { image: 'explorer.png', format: 'RGBA8888', size: { w: fw * frames.length, h: fh }, scale: '1' },
  };
  writeFileSync(out.replace('.png', '.json'), JSON.stringify(atlas, null, 2));
  record(path, fw * frames.length, fh, 'sprite-sheet', 'asset-sheet#45,59,61,62,60', { x: 0.5, y: 1 }, names);
}

function record(path, width, height, category, source, anchor, frames) {
  const id = path.replace(/\.(png|webp|json)$/, '').replaceAll('/', '.');
  const scene = path.startsWith('checkpoints/') ? path.split('/')[1] : path.startsWith('worlds/') ? 'world' : 'shared';
  manifest.push({
    id, path: `/assets/${path}`, format: path.split('.').pop(), width, height, anchor, category,
    scene, source, frames: frames ?? null,
    priority: scene === 'world' || scene === 'shared' || scene === 'english-academy' ? 'critical' : 'lazy',
    status: 'prepared',
  });
}

function label(px, w, h) {
  const map = new Int32Array(w * h);
  const out = [];
  let lab = 0;
  const bg = (i) => px[i * 4 + 3] < 48;
  for (let s = 0; s < w * h; s++) {
    if (bg(s) || map[s]) continue;
    lab++;
    let minX = w, minY = h, maxX = 0, maxY = 0, area = 0;
    const st = [s];
    map[s] = lab;
    while (st.length) {
      const i = st.pop(); area++;
      const x = i % w, y = (i / w) | 0;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const n = ny * w + nx;
        if (!bg(n) && !map[n]) { map[n] = lab; st.push(n); }
      }
    }
    if (area >= 250) out.push({ label: lab, x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 });
  }
  out.sort((a, b) => a.y - b.y || a.x - b.x);
  return { map, blobs: out.map((b, i) => ({ id: i + 1, ...b })) };
}
