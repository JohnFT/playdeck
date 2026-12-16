# Product Requirements — My Bucket List Adventure

An animated educational adventure, presented by John on a big screen, that walks an audience through
his seven bucket-list dreams while they practise English grammar and listening on their phones.

## Experiences
- **Host (desktop/presentation):** creates the session, shows QR + PIN, moves the character along the golden
  path, reveals clues and speaking hints, launches mini-games and questions, reveals answers, shows rankings,
  runs the final Millionaire-style competition and announces the winner.
- **Participant (mobile):** joins by QR/PIN without an account, gets an avatar, plays mini-games, answers,
  collects rewards, sees personal progress and ranking, reconnects after drops. Cannot control the adventure.
- **Practice (single screen, no backend):** the full adventure locally with the same content and rules. ✅ built.

## Content
Seven dreams + final arena, each with four storytelling stages (Dream, Motivation, Progress, Future), physical
clues, a distinct main mini-game, grammar + listening questions, and a unique collectible. Full definitions:
`packages/adventure-config/src/bucket-list.world.ts`, questions in `bucket-list.questions.ts`.
Personal facts come **only** from `design/references/bucket-list-source.pdf`; nothing is invented.

## Non-negotiables
- Visual fidelity to the approved illustrations (see `ASSET_INVENTORY.md` for what exists and what is missing).
- Server-authoritative scoring; answer keys never reach participants before reveal.
- Angular SSR without disabling SSR; browser-only libraries initialise after first render.
- Accessible DOM controls for every canvas interaction; reduced motion; mute; feedback not by colour alone.
- Real QR + real multiplayer — no simulated multiplayer shipped as final.

## Status (2026-12-15)
| Area | Status |
|---|---|
| Phase 0 — asset inventory, preparation pipeline, docs | ✅ |
| Phase 1 — Angular 22 SSR, zoneless, signals, Tailwind v4, routes, stores | ✅ |
| Phase 2 — Pixi world, camera, parallax, character movement, navigation | ✅ (limited by flattened art) |
| Phase 3 — English Academy end to end | ✅ (e2e-tested) |
| Checkpoints 2–7 | 🟡 playable: clues, story, questions, rewards; main mini-games fall back to question mode |
| Phase 4 — NestJS + Socket.IO + Redis + Postgres, QR lobby, phones | ⬜ contracts defined (`packages/contracts`) |
| Phase 6 — Millionaire Arena | ⬜ locked gate works |
