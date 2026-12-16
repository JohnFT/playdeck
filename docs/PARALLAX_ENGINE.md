# Parallax Engine

`WorldRenderer` builds one Pixi `Container` per `ParallaxLayerConfig` (depth-sorted). Each frame the
`Camera` gives every layer a screen offset:

```
offset = view/2 − (ref + (cam − ref) · factor) · zoom
```

`ref` is the camera's resting top-left, so far layers are framed correctly at rest and drift slower as the
camera moves. Factor 1 is the world; < 1 is far; > 1 is foreground (rendered after the character).

## Current world layers
| Layer | Factor X/Y | Notes |
|---|---|---|
| Sky strip | 0.15 / 0.3 | Behind the panorama's faded top edge (40 px alpha mask) |
| Terrain (approved panorama) | 1 / 1 | Nodes and character share this space |
| Atmosphere | 1.1 / 1.05 | Pooled motes + twinkling sparkles; hidden in reduced motion |
| Foreground vegetation | 1.35 / 1.15 | Tiled strip, drawn in front of the character |

Twelve independent layers (spec §9) require the panorama delivered in layers — the engine already accepts them
through config; no code change needed.

## Camera
Follow with exponential smoothing (`1 − e^(−k·dt)`), clamped to world bounds; base zoom fits ~700 world units
of height (less magnification of the 2172×724 panorama keeps it sharp on 1080p projectors); cinematic zoom multiplies it (GSAP). Opening shot pans down from the sky. Reduced motion: instant
follow, no intro, short travel.

## Performance
Single ticker; GSAP driven by it; ticker stopped while a close-up covers the canvas; DPR capped at 2 (1 on
low-power devices: ≤4 cores or ≤2 GB); textures unloaded on destroy; ResizeObserver instead of per-frame checks.
