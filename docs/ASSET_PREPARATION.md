# Asset Preparation

Run from the repo root: `npm run assets` (needs `tools/asset-pipeline/node_modules`, i.e. `npm i` there).

1. **Detect** — `node tools/asset-pipeline/detect-blobs.mjs <sheet> <outdir>` labels connected components
   (alpha channel when the sheet is transparent; otherwise near-white flood fill from the edges) and writes a
   numbered overlay PNG + JSON for review.
2. **Extract** — `extract.mjs` maps blob ids → asset paths. Each crop keeps **only its own component's pixels**
   (neighbours whose boxes overlap are masked out), then trims.
3. **Parallax strips** — the six strips are split by measured row gaps (sky 38–93, mountains 105–144,
   hills 145–185, islands 186–236, water 239–292, vegetation 293–352; x from 124 to skip label pills).
4. **Walk atlas** — idle + 4 walk frames are padded to one frame size, bottom-centre anchored (feet on the
   path), packed horizontally, and described in a Pixi-compatible JSON with `animations.walk`.
5. **Scenes** — full illustrations converted to WebP q86 (~10× smaller), originals untouched.
6. **Manifest** — `packages/adventure-config/src/asset-manifest.generated.ts` (id, path, format, size, anchor,
   category, scene, source, frames, priority, status). A unit test checks every file exists.

## Known limitations
- The animation sheet with the purple-backpack kid is an opaque mockup on a dark panel; not extracted.
- Sprites are small (~100 px tall) because the sheet is 1536 px wide.
- Flattened panoramas cannot yield mid-depth layers; see ASSET_INVENTORY §3 #5.
