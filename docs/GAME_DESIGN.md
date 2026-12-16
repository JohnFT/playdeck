# Game Design

## Core loop (per checkpoint)
Travel → Arrive (title card) → Explore (find clues; each clue reveals the next keyword of its story stage) →
Tell the story (host reveals keywords, then the optional sentence starter; presenter notes stay private) →
Main mini-game (3 questions) → Secondary game (1 question) → Rewards (chest, stars, collectible, badge) →
Continue (the character walks to the next station on its own).

**10 questions per checkpoint, 5 shown per play.** Each checkpoint banks 7 questions for its main mini-game
and 3 for the secondary one; a play picks 3 + 2 at random (`questionsPerPlay`; a live host can lower it to 0–5 per checkpoint), stable per browser tab so a
reload of the big screen keeps the same ones. The Millionaire final has its own 15 questions (`mf-q*`), never
asked in the checkpoints. Clues carry ordered speaking helps: have been → have already → haven't … yet →
am going to → will → may. (A "Listening challenge" is added automatically only if a checkpoint lists questions
outside its mini-games; none do now.)

## World map
- One continuous golden path through the approved panorama; the character physically walks it.
- Controls: **click a station** (walk/run there), **click the path** (walk to that point, limited to unlocked
  range), **← / →** (walk), **Enter** (go in), **N** (next checkpoint). The bottom bar mirrors everything as
  accessible buttons.
- Locked stations show a lock and refuse entry; the Millionaire Arena unlocks after all seven dreams.

## Speaking support
Hints, not scripts: 2–3 keywords per stage plus one sentence starter. The complete speech is never shown.

## Feedback
Correct: check icon + "Correct! +N points" + celebrating explorer + chime. Incorrect: ✗ mark + "Not this time"
+ correct answer outlined + explanation. Never colour alone.

## Rewards
XP (normalized per checkpoint), coins (XP/100), 1–3 stars by accuracy (≥90 % / ≥60 %), one collectible per
dream, one badge per dream. Inventory drawer in the HUD.
