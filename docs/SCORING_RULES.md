# Scoring Rules (`packages/game-rules`)

| Rule | Default |
|---|---|
| Correct answer | up to 1,000 points |
| Accuracy share | 80 % (800) |
| Speed share | 20 % × (1 − elapsed / limit) |
| Incorrect / timeout | 0, streak resets |
| Streak bonus | +50 per previous consecutive correct, capped at 250 |
| Open predictions | ungraded; 50 % participation points; streak unchanged |
| Final competition | × 2 |
| Checkpoint normalization | `raw / (n × (1000 + 250)) × 5000` — every checkpoint worth 5,000 max |

Elapsed time is clamped to `[0, limit]`. In live sessions the server measures it (receive time − its own
question start); client timestamps are ignored. All values are in `ScoringConfig` so the host can configure them.
