# Multiplayer (built)

Roles: **John = host/presenter** (big screen, controls everything). **Participants = players** (phones). John never answers.

## Run
`npm run live` → builds, starts SSR web on :4000 and the API on :3000 bound to the LAN IP, prints the URLs.
The lobby QR encodes `http://<LAN-IP>:4000/join/<PIN>` (localhost is replaced automatically, or set `PUBLIC_WEB_URL`).

## Server (`apps/api`, NestJS + Socket.IO)
- `SessionManager` — all rules, pure and unit-tested: 6-digit PIN, host token, join (no account, name 2–20
  chars, case-insensitive duplicates, max players, late-join flag), reconnect tokens, removal, locked-checkpoint
  enforcement, question start with server deadline, answer validation (shape, option ids, one per player,
  deadline + 600 ms grace), **server-time scoring**, reveal, per-checkpoint normalization, rewards, 6 h expiry.
- `GameGateway` — sockets only: host vs participant roles, idempotent envelopes (`eventId`), token-bucket
  rate limit (15 burst, 8/s), auto-reveal at deadline or when everyone answered, private `answer:result` per phone.
- **Persistence:** every change is saved (atomic write, ≤200 ms delay) to `apps/api/data/sessions/<id>.json`;
  on startup sessions are restored, open questions get their auto-reveal re-armed, and host/phones reconnect with
  their tokens. Finished games are archived in `apps/api/data/results/`. Corrupt files are set aside, never fatal.
  `DATA_DIR` changes the folder (`off` disables it). `npm run live` restarts a crashed server automatically.
  Single instance by design; Redis/Postgres only needed for multi-server hosting.

## Millionaire final
`final:start` (host) — needs all 7 dreams; picks 15 single-answer questions (round-robin over checkpoints,
easiest first, stable per session; idempotent after a host reload). Questions carry `final: true` and `level`.
Ladder points: question n of the final is worth 50 × n points (50, 100 … 750), added as-is to the score for a right answer; no speed bonus. Nobody is eliminated.
`lifeline:use` (phone) — once each per player: **50:50** (removes 2 wrong options for that phone only),
**audience poll** (other players' submitted answers so far), **+15 s** (personal deadline; auto-reveal waits).

## Events
Contracts in `packages/contracts`. Host: `session:create`, `host:attach`, `session:start`, `participant:remove`,
`checkpoint:enter`, `question:start`, `answer:reveal`, `checkpoint:complete`, `checkpoint:exit`, `session:complete`.
Participant: `session:join`, `session:reconnect`, `participant:ready`, `answer:submit`.
`session:join` takes `{ pin, displayName, avatarId? }`: players pick one of the six avatars on the join screen;
an unknown or missing id falls back to the next avatar in turn (players may share an avatar).
Server: `session:snapshot`, `participant:joined/left/removed`, `question:started` (no key), `answer:accepted`
(host only), `answer:revealed` (key + distribution), `answer:result` (private), `leaderboard:updated`,
`reward:earned`, `self:updated`, `final:completed`.

## Tests
`apps/api`: 25 tests — rules, settings, final, persistence (incl. a real server restart mid-game). `e2e/tests/live-multiplayer.spec.ts`: host
browser + 2 phone browsers play the whole English Academy, one phone reloads mid-game, rewards and ranking checked.
