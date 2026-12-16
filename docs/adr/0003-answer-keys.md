# ADR-0003: Answer keys behind a separate entry point
**Status:** accepted · 2026-12-15
**Decision:** Questions with keys live in `@bla/adventure-config/questions`. Only practice mode (lazy chunk)
and the server import it. Live sessions send `PublicQuestion` via `toPublicQuestion()`.
**Consequences:** A participant could read practice-mode answers from that chunk. For live competitions the
server should load the question bank from the database (Phase 4) so live keys never ship to browsers.
