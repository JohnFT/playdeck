# Mini-game Engine

- **Contract:** `MiniGameEngine<TConfig, TAction, TState>`; rules in plain classes, rendering in components.
- **Registry:** `MINI_GAME_REGISTRY` maps every `MiniGameType` to a component (practice mode).
- **Live mode:** the host sends `question:start` with the mini-game type; phones theme their pad by it.
  Scoring is identical for every game (server, `game-rules`), so no game is worth more than another.

| Piece | File | Used in |
|---|---|---|
| Sentence builder (tiles, drag/tap) | `mini-games/sentence-builder/*` | practice; phones use a tap-to-order pad |
| Themed answer pad (recruiter chat, golf holes, drum pads, Millionaire, classic) | `live/choice-pad.component.ts` | phones + practice |
| Themed progress (locks, meter, flags, equalizer, house reveal, herd + upgrades, stamps) | `live/mini-game-progress.component.ts` | phones (per player), big screen (group), practice |
| Big-screen live panel | `live/live-question-host.component.ts` | host |
| Millionaire | `live/millionaire-host.component.ts` + server `startFinal` / `useLifeline` | host + phones |

Progress is visual only: phone = that player's correct answers in the checkpoint; big screen = the group's
share of correct answers per question. Points always come from the server.
