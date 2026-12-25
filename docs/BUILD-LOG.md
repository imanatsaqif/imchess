# Build log

## 2026-12-25: planning
- Defined the goal (fewer blunders), a v1 spec and a roadmap before any code.
- Questioned whether an app was needed, given Lichess "Learn from your mistakes". Decided to build anyway: making it matters to the owner.
- Not yet tested: anything. No code exists.

## 2026-12-25: plan review
- Asked: re-read everything, what did I miss?
- AI mistake found on re-read: the phone test (step 1) had no deploy, which only came in step 7. Fixed.
- Approved: analysis in 2 minutes or less, demo mode with real games (opponent names removed), README, 10-game blunder baseline.

## Entry format
## date: step
- Asked:
- Done:
- What went wrong (including AI mistakes):
- How it was checked, and by whom:
- Decision and why:
- Next:

## 2026-12-25: doc cleanup
- Decided: goal is fewer blunders; fun features must not delay v1.
- Added build step 8 (demo mode, README), engine time settings in step 1, app-counted baseline.
- Not yet tested: anything. No code exists.

## 2026-12-25: step 1, engine timing page (built and deployed, phone test pending)
- Asked: run Stockfish on the phone and time one full game, after a plan review.
- Done: a plain Vite + TypeScript page at https://imanatsaqif.github.io/imchess/ running Stockfish 19 lite single-threaded at 0.2, 0.5 and 1 s per position. It compares large win-chance drops (20 points or more) with a slow reference run made on the PC (5 s per position).
- What went wrong (including AI mistakes):
  - The original pass test (2 minutes or less) could hardly fail, because time per position fixes the total. Added the comparison with the reference.
  - The AI first picked a grandmaster game. The reference found no large drops in it, so it could not test quality. Replaced with an anonymous finished Lichess game.
  - An interrupted npm install left a broken native file and a Windows-only lockfile. Reinstalled cleanly.
  - The engine load limit was 60 s, but one download of the live file took 76 s. Raised to 300 s.
- The owner then added a finished 10-minute game of their own. It replaced the placeholder, with both usernames removed.
- How it was checked, and by whom: the AI ran all three settings on the PC in a browser for each game, and the 0.2 s setting on the live site. The owner has not tested on the phone yet.

Lichess placeholder game:

| PC, 55-ply game | Time | Projected, 40 moves | Median depth | Compared with reference (3 large drops) |
|---|---|---|---|---|
| 0.2 s | 10.5 s | 15 s | 15 | missed 1 |
| 0.5 s | 26.3 s | 38 s | 17 | missed 1, 1 extra |
| 1 s | 52.1 s | 75 s | 19 | same 3 |

Owner's game (70 plies, reference 5 s, 12 large drops by both players):

| PC | Time | Projected, 40 moves | Median depth | Missed | Extra |
|---|---|---|---|---|---|
| 0.2 s | 13.9 s | 16 s | 15 | 3 | 2 |
| 0.5 s | 34.8 s | 40 s | 17 | 2 | 1 |
| 1 s | 69.2 s | 79 s | 18 | 2 | 0 |

- Seen: two 0.2 s runs of the same game gave different lists, so drops near 20 points are not stable. The size of a drop also changes with search time (34.Qc7+ was 91 in the reference, about 45 at all three settings).
- Decision and why: no engine setting chosen; that needs phone results. MEMORY.md and the PRD stay out of the public repo because they hold personal details. Published from a gh-pages branch, because the GitHub token cannot push workflow files.
- Next: owner runs the page on the phone, noting battery before and after. Then choose an engine setting.

## 2026-12-25: step 1, phone results
- Asked: the owner ran the timing page on their phone (Samsung M15, power saving mode on) and sent the results.
- Done: all three settings finished within 2 minutes. Engine load 5.3 s. Wake lock worked. Battery read 91% before and after.

| Phone, owner's game | Time | Projected, 40 moves | Median depth | Missed / extra, both players | Missed / extra, owner's moves only |
|---|---|---|---|---|---|
| 0.2 s | 14.1 s | 16 s | 12 | 4 / 0 | 3 / 0 |
| 0.5 s | 34.9 s | 40 s | 14 | 2 / 2 | 0 / 1 |
| 1 s | 69.5 s | 79 s | 15 | 2 / 1 | 1 / 0 |

- How it was checked, and by whom: run by the owner on the phone, compared with the PC reference by the page.
- Limits: one game and one run per setting. Earlier PC runs showed that drops near 20 points change between runs.
- Proposed, not yet approved: 0.5 s for every position, then a 2 s second look at the candidate blunders.
- Next: owner approves the setting, then step 2.

## 2026-12-25: step 2, PGN paste and board
- Asked: do step 2, then stop. The engine setting from step 1 was approved: 0.5 s for every position, then a 2 s second look at candidate blunders.
- Done: a paste screen and a board with first, previous, next, last, flip, a tappable move list and arrow keys. `domain/pgn.ts` accepts one finished standard game. It refuses empty, invalid, unfinished, move-less, multiple and non-standard games, each with its own message. The engine test moved to `engine-test.html`.
- Dependencies added: vue, chess.js, @lichess-org/chessground, vitest (all in the tech design) and @vitejs/plugin-vue (needed to build Vue files).
- What went wrong (including AI mistakes): the first board had its a-h letters off their columns (chessground's default style). Seen in a screenshot and fixed.
- How it was checked, and by whom: the AI ran 19 unit tests and used the page at phone size in a desktop browser, including the owner's full game. Not yet tried by the owner on the phone.
- Known limits: an edited result cannot be detected. A refresh loses the open game, because storage is step 5. The type check does not cover the code inside `.vue` files.
- Next: owner tries it on the phone, then step 3.
