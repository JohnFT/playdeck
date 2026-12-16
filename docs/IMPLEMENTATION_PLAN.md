# Implementation Plan

| Phase | Scope | Exit criteria |
|---|---|---|
| 0 ✅ | Inventory, pipeline, docs | Manifest test green; missing assets listed |
| 1 ✅ | Angular SSR foundation | Build + prerender; no browser APIs on server |
| 2 ✅ | World engine | Character walks the path; camera; parallax; keyboard/click |
| 3 ✅ | English Academy | Playwright slice green |
| 4 | NestJS modular monolith: sessions, participants, gateway, scoring, Redis state, Postgres (Prisma) final results; QR lobby (real join URL); mobile participant UI; reconnection | Multi-context Playwright: host + 3 phones, duplicate answers ignored, unauthorized host command rejected |
| 5 | Mini-games 2–7 with their art; tune clue positions | Each checkpoint has its own playable main game |
| 6 | Millionaire Arena: 15-question ladder, lifelines, double points, podium | Winner computed server-side and persisted |
| 7 | Production: Docker images, CI e2e, perf budget, a11y audit | Lighthouse a11y ≥ 95; 60 fps on a mid laptop |

**Before Phase 5 visuals can be accepted, the art in ASSET_INVENTORY §3 #1–3 is required.**
