# Architecture

```
bucket-list-adventure/
├── apps/web/                 Angular 22 · SSR (@angular/ssr, Express) · zoneless · signals · Tailwind v4
│   ├── public/assets/        prepared assets (generated — see ASSET_PREPARATION.md)
│   └── src/app/
│       ├── core/services/    BrowserStorage (SSR-safe), MotionPreference
│       ├── stores/           AdventureStore, CheckpointStore, QuizStore, RewardStore, AudioStore
│       ├── game-engine/      PixiJS world renderer (browser-only, lazy chunk)
│       │   ├── renderer/     WorldRenderer — layers, nodes, character, input, cinematics
│       │   ├── camera/       Camera — follow, clamp, zoom, parallax offsets (pure)
│       │   ├── navigation/   PathTrack — arc-length path, nearest point (pure)
│       │   ├── animation/    GsapClock — runs GSAP from the Pixi ticker (one loop)
│       │   ├── particles/    Atmosphere — pooled motes + sparkles
│       │   └── world-engine.service.ts  Angular facade (no-ops until ready)
│       ├── features/
│       │   ├── home/ practice/ checkpoint/ rewards/
│       │   ├── mini-games/   core (contract, registry, host) · sentence-builder · quiz-runner
│       │   └── host/ join/ play/   route shells (live mode = Phase 4)
│       └── shared/components/
├── packages/                 framework-free TypeScript, consumed via tsconfig paths (no build step)
│   ├── game-models/          domain types (checkpoints, clues, questions, manifest, phases)
│   ├── game-rules/           evaluation, scoring, normalization, state machine, progression
│   ├── contracts/            typed Socket.IO events (host / participant / server)
│   └── adventure-config/     world + questions (separate `/questions` entry with answer keys) + manifest
├── tools/asset-pipeline/     detect-blobs.mjs, extract.mjs (sharp)
├── design/                   untouched originals, mockups, reference PDF
├── e2e/                      Playwright
└── docs/
```

## Key decisions
- **Modular monolith, shared packages.** Rules live in `game-rules` so the future NestJS server and practice
  mode run identical scoring and validation (ADR-0002).
- **Pixi for the world, DOM for close-ups.** The map is a Pixi scene (parallax, movement, camera). Checkpoint
  close-ups, panels and mini-games are DOM over the illustration: crisp text, real buttons, screen readers,
  container-query scaling (ADR-0001).
- **Signals for meaningful state only.** Positions, camera and animation live inside the renderer; Angular
  hears about arrivals, not frames. Stores are scoped to the practice page (fresh state per visit).
- **Single animation loop.** While the world renders, GSAP is driven by Pixi's ticker. When a close-up covers
  the canvas, Pixi stops and GSAP returns to its own ticker.
- **Answer keys isolated** behind `@bla/adventure-config/questions` (ADR-0003).
- **Data-driven.** New adventures = a new `AdventureWorld` + question bank + assets; no renderer changes.
