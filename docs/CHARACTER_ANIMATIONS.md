# Character Animations — John (presenter)

Source: `design/original-illustrations/assets/john-character-sheet.png` → `tools/asset-pipeline/extract-john.mjs`.

| State | Asset | Where |
|---|---|---|
| Idle + breathing | `idle-1` (side turnaround) + scale-Y sine | World map |
| Walking | `walk-1…5` | World map |
| Running | `run-1…5` (distance > 450) | World map |
| Jump / celebrate | `jump-1…4` + GSAP hops | World map after completing a checkpoint |
| Interacting | `interact-1` | Atlas ready, not yet triggered |
| Talking / thinking / happy / laugh / wink / surprised | `{formal,cowboy}/expressions/*.png` | Story panel, quiz feedback, rewards, phones |
| Standing presenter | `{formal,cowboy}/portraits/front.png` | Checkpoint close-ups (`presenterSpot`) |

Outfit: formal everywhere; **cowboy is equipped automatically at the Cattle Farm** close-up (front pose + cowboy
expressions) and removed on leaving. The map stays formal because the sheet has no cowboy walk frames.
Anchor: bottom-centre. Map height 84 world units. Participants are never shown as John: they use the six
approved avatars.

## Cowboy outfit on the map (2026-12-15)

The renderer loads both atlases and `setOutfit()` swaps textures in place (one shared world scale, so John
keeps his size). On the map John dresses for where he is heading: `travel()` sets the destination checkpoint's
`characterOutfit` (cowboy to/at the Cattle Farm, formal elsewhere); leaving a checkpoint keeps the outfit.

## Presenter bust in close-ups (2026-12-15)

The checkpoint scenes show John as a half-body bust cut from the duo portrait (`extract-busts.mjs`:
purple backdrop and sparkles removed, figures split), the sharpest John art available. `presenterSpot`
is now the bust's centre x, base y and height: it rests on the scene's bottom edge (behind the Play
button) in six scenes, and on top of the story panel in European Adventure, where the table fills the
foreground. The old full-body `front.png` (~240px tall) is no longer used in scenes.
