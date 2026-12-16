# ADR-0002: Shared, framework-free rules packages
**Status:** accepted · 2026-12-15
**Decision:** `game-models`, `game-rules`, `contracts`, `adventure-config` are plain TypeScript consumed via
tsconfig paths (no build step). Server and practice mode import the same evaluation, scoring and state machine.
**Consequences:** One source of truth; tests run in Vitest without Angular. Packages must stay free of
browser/Node-only APIs.
