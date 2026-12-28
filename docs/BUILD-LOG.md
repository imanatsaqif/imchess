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

## 2026-12-25: step 3, blunder detection
- Asked: do step 3, then stop.
- Done: choose your side, tap "Find my blunders", and see the total and the 3 worst. Tapping one shows it on the board. The best move is deliberately not shown, because guessing comes first in step 4.
- How it decides (`domain/analysis.ts`): 0.5 s on every position, then 2 s on moves that lost 10 points or more of win chance. A blunder is a confirmed drop of 20 or more. The engine's own first choice never counts. All blunders are counted, not only 3, because the success measure needs the total. Time per position shrinks for long games, so the search stays under 110 s.
- How it was checked, and by whom: the AI ran 33 unit tests (14 new), then the real detection code with the real engine on 5 finished games on the PC, and the page at phone size in a desktop browser. Not yet tried by the owner on the phone.

| Game, side checked | Time | Found | Missed | Extra |
|---|---|---|---|---|
| Owner's game, White | 97 s | 8 | 0 | 1 (21.h3: 22 here, 18 in the reference) |
| Lichess game 1, White | 25 s | 1 | 0 | 0 |
| Lichess game 2, Black | 41 s | 1 | 0 | 0 |
| Lichess game 3, Black | 52 s | 1 | 0 | 0 |
| Lichess game 4, Black | 33 s | 1 | 0 | 0 |

The owner's game was compared with the 5 s reference run, the others with the analysis Lichess stores (same 20-point rule).

- What went wrong (including AI mistakes): the AI had estimated about 80 s for a 40-move game with 10 candidates. The owner's 35-move game had 16 candidates and took 97 s.
- Open problem: the count is not repeatable. A second run of the owner's game, on the page, took 97 s and found 6 blunders instead of 8. The two worst were the same (34.Qc7+, 35.Bc6), but the third was 12.Bb5 instead of 16.d3. Likely cause: searching by time does a different amount of work each run. This matters because success is measured by the count. Proposed, not tested or approved: search a fixed number of positions (nodes) instead of a fixed time.
- Known limits: only one of the 5 games is the owner's. Drops near 20 can still go either way. Results are lost on refresh until step 5.
- Next: owner tries it on the phone. Decide on the repeatability fix before step 4.

## 2026-12-25: step 3 fix, repeatable blunder counts
- Asked: test the fix for the changing count (8, then 6, on the same game).
- Done: the engine now searches a fixed number of positions (nodes) instead of a fixed time. 50,000 nodes on every position, then 400,000 on moves that lost 10 points or more. Long games are capped at 18 million nodes in total. This replaces the 0.5 s + 2 s setting from step 1.
- How it was checked, and by whom: the AI ran 5 games twice at each of 6 sizes on the PC. All 30 pairs of runs were identical. The app and the engine test page then found the same 7 blunders in the owner's game. 33 unit tests pass.

| Nodes, first / second look | Missed (5 games) | Extra (5 games) |
|---|---|---|
| 30,000 / 200,000 | 2 | 3 |
| 50,000 / 200,000 | 1 | 2 |
| 50,000 / 400,000 (chosen) | 0 | 1 |
| 100,000 / 400,000 | 1 | 2 |
| 200,000 / 800,000 | 2 | 1 |
| 300,000 / 1,200,000 | 0 | 1 |

- Time on the PC for the owner's game: about 30 s, down from 97 s.
- What went wrong (including AI mistakes): step 1 approved a time-based setting without checking that it gave the same answer twice.
- Known limits: same count every time does not mean every count is right; moves near the 20-point line can still land on either side of it. The size was chosen on the same 5 games it was tested on. Time now depends on the device: the phone needs about 130,000 nodes per second for this game, or 150,000 for the longest, to stay within 2 minutes. Not measured yet.
- Next: owner runs "Blunder check" on the engine test page on the phone.

## 2026-12-25: step 3, phone speed
- Asked: the owner ran "Blunder check" on the phone and sent the results.
- Result: the phone found exactly the same 7 blunders as the PC, but took 131.1 s, over the 2-minute limit (15.5 million nodes at 118,000 per second).
- Done: tightened the caps to 4 million nodes for the first look and 8.5 million for the second, 12.5 million in total (was 18). Only long games, or games with more than about 10 suspects, get less work per position.
- How it was checked, and by whom: the AI ran the 5 games twice each on the PC. Both runs matched for every game.
- Cost: in the owner's game 17.fxg5 (21 in the reference) is no longer found and 21.h3 (18) now is. Total still 7, same three worst. The other 4 games did not change.
- Expected on the phone, calculated and not measured: about 102 s for this game, about 106 s at most.
- Next: owner confirms the time on the phone, then step 4.

## 2026-12-25: step 3 confirmed on the phone
- Result: the owner ran "Blunder check" on the phone with battery saving on. 97.8 s (limit 120 s), 12.0 million nodes at 123,000 per second, and the same 7 blunders as the PC.
- Decision and why: engine settings are now fixed, because changing them would change the blunder counts and the 10-game baseline.
- Not checked: the owner using the main app (paste, board, blunder list) on the phone.
- Next: step 4, the guess-then-check screen, when the owner says so.

## 2026-12-25: step 4, guess-then-check screen
- Asked: do step 4 with a "Show all blunders" button, then stop.
- Done: tap a blunder to see the board just before it, and play a safer move. The engine checks it, with retry or "Show the answer". The answer shows the best move, the opponent's reply to the original move, and both on the board with arrows. The list shows the 3 worst by default, or all, and marks each one solved or seen.
- How a guess is judged (`domain/guess.ts`): the positions after the best move and after the guess are searched with the same number of nodes (400,000). It passes if it loses less than 5 points of win chance. The original move is always refused.
- Not included: short reasons ("this leaves a piece undefended"). They are in the v1 plan but in no build step. Proposed as a small step after this one.
- What went wrong (including AI mistakes): two wrong expectations in the AI's own unit test (one used an impossible position). Reopening a solved blunder and viewing the answer would have lost its "Solved" mark; fixed.
- How it was checked, and by whom: the AI ran 43 unit tests (10 new) and clicked through the owner's game at phone size in a desktop browser: original move refused, weak move refused, best move accepted, promotion, show answer, show all. A good second-choice move (2.e4 where the engine preferred 2.e3) was accepted. Playing as Black was opened but no guess was made. Not yet tried by the owner on the phone.
- Engine settings for counting blunders: unchanged, still 7 in the owner's game.
- Known limits: progress is lost on refresh until step 5. A guess needs up to 800,000 nodes, so by calculation up to about 7 s on the phone; not measured.
- Next: owner tries it on the phone, then short reasons or step 5.

## 2026-12-25: short reasons
- Asked: do short reasons, then stop.
- Done: `domain/reasons.ts` with the four rules from the design: allows checkmate, lets a piece be taken for free, allows a fork, misses a free piece. The first rule that fits is shown above the answer; otherwise nothing is shown.
- What counts as proof: a rule needs the board and the engine's line to agree. "For free" means no legal recapture, and the owner is still down that piece after their best answer. A fork must win one of its targets in the engine's line, and the forking piece must be safe from capture.
- How it was checked, and by whom: the AI ran 56 unit tests (13 new, including cases that must stay silent) and listed the reasons for 17 real blunders from 5 finished games. It checked each reason given against the position. The screen was checked at phone size in a desktop browser. Not yet tried by the owner on the phone.

| Real blunders | Reason given | True | No reason |
|---|---|---|---|
| Owner's moves | 1 of 7 | 1 | 6 |
| All, both players | 4 of 17 | 4 | 13 |

- Known limits: most blunders get no reason. The "missed a free piece" rule did not fire on any real blunder, so only unit tests cover it. Blunders that lose by several small steps, by losing a pawn near the king, or by missing the opponent's threat are not covered.
- What went wrong: nothing found in this step. The low coverage was not predicted to the owner beforehand.
- Next: owner tries it, then step 5, Chess.com sync and storage. More rules only after seeing which blunders lack a reason in more of the owner's games.

## 2026-12-25: more reasons and a fallback
- Asked: the owner asked what happens to blunders without a reason, and added their recent games. Then: add five new rules and the fallback.
- Done, rules (general chess rules, not tied to one player): missed checkmate, wins a pawn but loses a piece, a cheaper piece takes a stronger one, a checkmate threat ignored or allowed, and a pawn that promotes.
- Done, fallback: "Punishment" can be stepped through move by move. With no proven reason, the app says so and gives plain facts (check or capture, material count). "Copy for AI" copies the position and engine moves, without names. The app sends nothing.
- How it was checked, and by whom: the AI ran 72 unit tests (16 new), then listed the reasons for 56 real blunders from 14 finished games, including both players in some, and checked each reason against the position. The screen was checked at phone size in a desktop browser. Not yet tried by the owner on the phone.

| Real blunders | Reason given | True | Before this step |
|---|---|---|---|
| Owner's moves, 11 games | 14 of 31 | 14 | 7 of 31 |
| All 56 | 22 | 22 | not counted |

- What went wrong (including AI mistakes): the AI had told the owner to expect 15 of 31 and used 21.Rxb7 as an example of winning a pawn; it took a bishop, so the rule correctly stays silent. Two texts claimed more than was proved ("for a knight", "you lost material") and were reworded. The AI text first held the owner's rating, which would have been published; removed.
- Known limits: 17 of the owner's 31 still have no reason. The checks were done by the same AI that wrote the rules. AI chat answers can be wrong; the app says so.
- Next: owner tries it on the phone, then step 5, Chess.com sync and storage.

## 2026-12-25: step 5, Chess.com sync and storage
- Asked: do step 5, then stop.
- Done, sync: the owner types their Chess.com username and gets finished standard games from the 2 latest months with games, one request at a time. Variants are skipped. Each month is saved as it arrives, so a later failure keeps it.
- Done, storage: games, found blunders and which ones were reviewed are kept in the browser (IndexedDB, no new dependency). The same game synced and pasted counts once. The side is picked automatically when the username is in the game.
- How it was checked, and by whom: the AI ran 81 unit tests (9 new). In a desktop browser at phone size, with a well-known public account: first sync (34 games), second sync (0 new), unknown and invalid usernames, no connection, a pasted copy of a synced game with another date, results after a reload, and a failed save. Not yet tried by the owner, on the phone, or with the owner's account.
- What went wrong (including AI mistakes): Chess.com refused command-line requests (403), so its answers were checked from the browser, where the app runs. The AI's own review found two problems, both fixed: a result could be lost without a message if the game had failed to save first, and the paste box was below a long list.
- Known limits: Chess.com can take 12 hours or more to list a new game, so pasting stays. Clearing site data deletes everything; backup is planned for v1.1. Games cannot be deleted in the app.
- Next: owner tries the sync on the phone, then step 6, puzzles.

## 2026-12-25: clearer text when no reason rule matches
- Asked: the owner tried the live app on their own account (230 games synced). They found the answers confusing, and said the "no proven reason" message made them stop reading.
- Done: that sentence is gone. The text now starts with the opponent's best reply, by name, and says to tap Punishment. It still claims no cause. It no longer states when no material is lost.
- How it was checked, and by whom: the AI ran the unit tests and the build. The owner has not seen the new text yet.
- Next: the owner decides on explaining the best move and on optional AI.

## 2026-12-26: "Explain why" with free AI
- Asked: the owner found answers confusing without a "why" and wanted AI built in. They approved sending positions to free AI services, with automatic switching between them.
- Done: "Explain why" gives three short parts: why the move was bad, why the best move works, and a question for next time. Stockfish still chooses the moves. The prompt spells out the board and what each moved piece attacks and defends. The app refuses answers that name impossible moves, misplaced pieces, or speak as the opponent. Order: Gemini 3.6 Flash, 3.5 and 3.1 Flash-Lite, then GLM and Gemma through OpenRouter. Explanations are saved. Keys are the owner's own and stay in the browser.
- How it was checked, and by whom: the AI ran 90 unit tests, and tested the screens with a fake AI, then with real ones on real blunders from the owner's games. The AI compared each answer with the board:

| Final version | Answers | False claims | Time |
|---|---|---|---|
| Gemini 3.6 Flash | 10 | 0, with 2 loosely worded | 12 to 18 s |
| Gemini Flash-Lite (3.5 and 3.1) | 12 | 1 | 1 to 3 s |

- What went wrong (including AI mistakes): the first choice, Gemini 3.8, was overloaded or timed out in every test and was dropped. In the first round, models claimed attacks that did not exist; listing attacks and defences for every move reduced this. One answer was written as the opponent; now refused. The AI first called an answer correct that had a wrong detail, found on a second reading.
- Known limits: Google allows 20 free requests a day for 3.6 Flash. Every OpenRouter model tried was overloaded, so that backup has never given a real answer yet. Wrong ideas can still pass the check. The checking was done by the same AI that built it.
- Next: owner tries it on the phone, then step 6, puzzles.

## 2026-12-26: step 6, puzzles
- Asked: do puzzles, then stop.
- Done: the 3 worst blunders of each game become puzzles once they are reviewed. A puzzle returns after 1, 3, 7 and 21 days, counted in calendar days, and is done after the last one. Only a first-try solution moves it on; a wrong guess or showing the answer brings it back the next day. The home screen shows how many are due, or when the next one comes. Blunders reviewed before this step are included and due at once.
- How it was checked, and by whom: the AI ran 97 unit tests (7 new). At phone size in a desktop browser, with real games: 12 puzzles made from earlier reviews, a first-try solution, a wrong guess then the right one, shown answers, a reload, and the clock moved 1 and 3 days ahead. Not yet tried by the owner or on the phone.
- What went wrong (AI mistake): puzzle results were not saved at first, because IndexedDB cannot store Vue's deep proxies. Unit tests did not catch it; the browser test did, and the app showed its save error. Fixed and tested again.
- Known limits: the intervals are a starting guess. There are no reminders; the owner has to open the app.
- Next: owner tries it on the phone, then a design pass, then step 7, PWA.

## 2026-12-27: Stitch connection for the design pass
- Asked: connect Google Stitch so the AI can use it directly for the design pass.
- Done: added `.mcp.json` with the Stitch address. It reads the key from the `STITCH_API_KEY` environment variable; the key is not in the project. The app itself is unchanged.
- How it was checked, and by whom: the AI checked only that the file is valid JSON. The connection is untested: the owner has not set the key yet.
- Known limits: the setup and the free price come from third-party articles, not from Google's own pages. Design prompts and any screenshots sent go to Google.
- Next: owner creates and saves the key and restarts the Claude app, then the AI tests the connection.
- First connection test, same day: Google accepted the saved key in a direct call, but the Stitch tools inside Claude Code were refused, because the running Claude app had not picked up the key. No designs made yet.
- What went wrong: the owner had restarted the app, but it still did not pass the saved key on; why is not known. `.mcp.json` now gets the key from Windows through `scripts/stitch-headers.ps1`. The script was tested and finds the key; the Stitch tools have not been retried yet.
- Second connection test, same day: it works. The AI listed the owner's Stitch projects through the Stitch tools in Claude Code, with the key supplied by `scripts/stitch-headers.ps1`. One project came back: "Scoresheet Chess Blunder Reviewer" (private). Only listing was tested; no designs were opened, made or changed.

## 2026-12-27: Stitch screens, chess fixes and a bolder look
- Asked: fix the board colours and the sample position in Stitch, and make the design more fun, vibrant and bold.
- Done: all four Stitch screens (Home, Guess, Answer, Done) were replaced. a1 is now dark. The new sample position is `2r5/p5kp/1p2ppp1/3K4/P7/1P4PB/4R2P/8 w`: Kxe6 loses the rook to Re8+, and Bxe6 is best. Each screen has one strong colour, very large headlines and big chess pieces. The app itself is unchanged.
- How it was checked, and by whom: the AI checked the legal moves and both answer boards with chess.js, and the position with the app's Stockfish (600,000 nodes: win chance 88% before, 15% after Kxe6). It clicked through the Guess screen by script, viewed all screens at 390 x 884 in desktop Edge, and downloaded them from Stitch again to compare. The owner has not reviewed the look yet.
- What went wrong: Stitch refused every prompt edit on this project ("Precondition check failed"), so the AI wrote the screens itself and uploaded them. The AI's first replacement position was too weak an example (White was still winning after the blunder) and was changed.
- Known limits: the Stitch design system page still describes the old, paler style. The day streak and Hint button are in the design but not decided for the app.
- Next: owner reviews the screens.

## 2026-12-27: Stitch screens, matching pieces and animation
- Asked: the owner liked the bold look. They asked for the big pieces on the Answer screen to match the pieces in the moves, and for animation with anime.js.
- Done: the Answer screen reads its big pieces from the move names (blunder, punishment, best move) and draws them in the right colour. All four Stitch screens now have motion from anime.js 5.1.0: pieces slide on the board, the win chance counts down, the blundered piece falls over, and the Home and Done screens have an entrance. With reduced motion switched on, everything shows at once. The app itself is unchanged and has no new dependency.
- How it was checked, and by whom: the AI viewed frozen frames of the motion and several other move pairs (queen, knight, castling, pawn, playing Black) in desktop Edge. In real time all four screens finished their entrance within about 1.5 seconds without script errors, and fast tab switching ended on the right state. The legal moves, both boards and the Guess clicks were tested again. The screens were downloaded from Stitch and match the local files. The AI did not watch the motion live or open the screens inside Stitch or on a phone.
- What went wrong: the AI first drew the queen over the "15%", let the Done badges collide while appearing, and let pieces cover the top bar and the arrow tips. All fixed before upload.
- Known limits: the moves and positions are still one fixed sample. The animation loads from the internet (jsDelivr); without it the screens are still.
- Next: owner reviews the motion. Using anime.js in the app needs the owner's yes.

## 2026-12-27: colour palette options
- Asked: step back and explore great colour palettes, using every useful source, not only coolors.co.
- Done: the AI looked through palettes on Coolors, Color Hunt and Happy Hues, and at third-party listings of the Duolingo, Kahoot and Headspace colours. It fitted six palettes to the four screens: Ultraviolet & Lime, Fiesta, Cobalt & Bubblegum, Watermelon Mint, Lemon Club and Night Shift (dark). A local page switches between them and the current colours. Stitch and the app are unchanged.
- How it was checked, and by whom: the AI calculated text contrast for 19 colour pairs in each palette; all six new ones pass. It simulated red-green colour blindness for the blunder and best-move colours, viewed all 24 screens in desktop Edge, and tested the switching by script.
- What was found: the current blue design has small board letters just under the contrast target (3.8 against 4.5), and its red and green look similar to people with red-green colour blindness.
- Known limits: some shades differ from the original palettes to keep text readable. Not viewed on a phone.
- Next: owner picks a palette.
- Follow-up, same day: the owner asked for more palettes that look professional, modern and sleek, keeping the others. Five were added to the page: Midnight & Gold, Graphite & Ember, Black & Signal, Nordic Slate and Deep Sea (dark). The AI checked text contrast (all five pass), viewed the new screens in desktop Edge and tested switching between all 12 by script. Fixed on the way: badges on the Black & Signal Done screen were invisible, green on green. Red and green are still hard to tell apart with red-green colour blindness in Midnight & Gold, Graphite & Ember and Nordic Slate. Stitch and the app are unchanged.

## 2026-12-27: Black & Lime in Stitch
- Asked: the owner was torn between the sleek and the fun palettes and wanted both.
- Done: the AI blended them into a 13th palette, Black & Lime: black and white, lime for best moves and main actions, hot pink for blunders, and a grey board. All four Stitch screens now use it, replacing the blue version. The app itself is unchanged.
- How it was checked, and by whom: the AI calculated text contrast (all pairs pass) and simulated red-green colour blindness (blunder and best-move colours are the easiest to tell apart of all 13 palettes). It viewed all screens and states in desktop Edge, tested the palette page by script, and downloaded the screens from Stitch again: they match the local files. Not opened inside Stitch or on a phone.
- Known limits: the Stitch design system page still describes the old, paler style. The blue version is kept only in the AI's temporary folder.
- Decision: the owner chose to keep Black & Lime.
- Next: bring the design into the app, when the owner says so.

## 2026-12-27: Black & Lime in the app, Home screen
- Asked: bring the Stitch look into the app one screen at a time, Home first, with puzzles due as the main action and username and paste made small. Behaviour unchanged, no Hint button or day streak, name stays imChess.
- Done: Home has a black block with the number of puzzles due, a lime knight and one lime button. "Get new games", "Change name" and "Paste a game" are one small line below. With nothing due, the block says when the next puzzle comes and the button gets new games. In the games list, pink means blunders still to review, grey all reviewed, lime no blunders. The other screens got the new colours, fonts and grey board, but keep their layout for now.
- Decided by the owner: the fonts (Wix Madefor Display, Instrument Sans, Source Code Pro; open licence, 54 kB together) are stored in the app, so nothing loads from the internet. The game screen gets its own redesign after the end screen. No anime.js: the motion on Home is plain CSS.
- How it was checked, and by whom: the AI ran 98 unit tests (1 new) and the build. In a desktop browser at 390 and 360 pixels wide, with the owner's real games: 10 puzzles due, nothing due (clock moved back 2 days), first use, a badly written and an unknown username, a real sync of 238 games, a second sync, a wrong PGN, opening a game and starting the puzzles. Not tried on the phone, and the motion was not watched live.
- Known limits: a game stays pink until all its blunders are reviewed, not only the 3 worst. The Guess and Answer screens are half old, half new until their turn.
- Next: owner reviews Home, then Guess.

## 2026-12-27: Black & Lime in the app, Guess screen
- Asked: Guess should be almost only the board, with buttons near the thumb. Puzzles stay hard, behaviour unchanged.
- Done: a lime block holds the opponent, the move number, the puzzle count, one headline ("You played Qxb7. Find a safer move.") and the board, now nearly as wide as the screen. One short message sits below it, and the buttons stay at the bottom. A wrong guess turns the message pink. Tapping a piece marks it lime and shows its legal moves as dots, as before in new colours. The big "Back to your games" button became an arrow at the top left. Reviewing blunders inside a game uses the same screen.
- How it was checked, and by whom: the AI ran 98 unit tests and the build. In a desktop browser at 390 x 760 and 360 x 640, with the owner's real puzzles: the move played in the game, a bad move (15% against 80%), a promotion, a good second-best move, a check that failed because the engine was blocked, showing the answer, the next puzzle and going back. The puzzle results changed by testing were put back afterwards. Not tried on the phone.
- Known limits: the Answer step keeps its old layout and its green and red arrows until its turn.
- Next: owner reviews Guess, then Answer.

## 2026-12-27: Guess screen, second design
- Asked: the owner asked for a better design of Guess, without naming a part. The AI chose the direction.
- Done: the lime block, the message box and the big black button are gone. The whole screen now shows the state: black while thinking, pink when a guess is wrong. The headline and messages share one place above the board, next to the blundered piece, knocked over. The board goes edge to edge, sits lower and does not move between states. "Show the answer" is a small link, so it tempts less. The message after repeating the game move is shorter: "You played Qxb7 in the game."
- Decided: this departs from the Stitch version of Guess, which was lime. Lime now only marks the main button and the tapped piece with its legal moves.
- How it was checked, and by whom: the AI ran 98 unit tests and the build. In a desktop browser at 390 x 760 and 360 x 640, with the owner's real positions: the game move, a bad move, a promotion, a failed check, showing the answer and going back. Puzzle results changed by testing were put back. Not tried on the phone, and the motion was not watched live.
- Next: owner reviews Guess, then Answer.

## 2026-12-27: chess board redesign
- Asked: redesign every aspect of the board; the owner named the last-move squares and the move dots as ugly.
- Done: new flat pieces that match the large pieces beside the board, drawn from one shared file and larger than before. Softer light and dark grey squares. The last move is a soft lime tint (pink on a wrong guess) instead of a black ring. Possible moves are soft grey dots; a piece that can be taken gets darkened corners. The tapped piece is lime and a king in check is pink. Coordinates now sit below the pieces instead of on top. Arrows: black on lime squares for the best move, pink for the opponent's reply. The library's own piece and colour files are no longer used.
- Decided: the squares are now #dcdcdc and #9b9b9b, not Stitch's exact #f7f7f7 and #a3a3a3, because white pieces faded on near-white squares.
- How it was checked, and by whom: the AI ran 98 unit tests and the build, and viewed real positions in a desktop browser at 390 and 360 pixels wide: a tapped piece, captures, a wrong guess, best move, punishment, a checkmate and both sides. Puzzle results changed by testing were put back. Not tried on the phone.
- What went wrong: the AI's first king had a cross that disappeared on light squares, and its first queen looked thin. Both were redrawn.
- Next: owner reviews the board and Guess, then Answer.
- Bug found by the owner, same day: in a wide, short window the board was taller than the space left, and the bottom bar slid over it with the pieces showing through. The AI had only checked phone sizes. The board now fits the window height and the bar no longer floats. Measured at 360 x 640, 390 x 760, 690 x 600, 651 x 682 and 1200 x 900: everything fits without overlap or scrolling. On a phone held sideways (844 x 390) the page scrolls.

## 2026-12-27: Answer screen redesign
- Asked: show one idea at a time: what the opponent does, the better move, why. Show the win chance drop big.
- Done: Answer now has three steps in the same layout as Guess, so the board stays in place. Pink: the win chance drop, very large and counting down, with the opponent's reply and the moves that follow. Lime: the better move. White: the reason, with the AI explanation below it. One main button goes forward and a small arrow goes back. A solved puzzle starts with lime. Tapping a move in the line shows it on the board, which replaces the old back and forward buttons. The bar beside the reason is gone.
- Decided: "Explain why" is now called "Ask the AI for more", because the step itself already shows why.
- How it was checked, and by whom: the AI ran 98 unit tests and the build. In a desktop browser at 390 x 760, 360 x 640 and 690 x 600, on a copy of the real games so the owner's results stayed untouched: showing the answer, a best move, a good move that is not the best, stepping back, tapping a move, all 8 puzzles that were due to the end, blunders opened from a game, saved AI explanations and the key form. Not tried: a new AI request, the reduced motion setting and the phone.
- What went wrong: with a good move that is not the best, the headline named one move while the arrow showed another. Both now show the best move. On the small screen the text first pushed the page a few pixels too tall.
- Next: owner reviews Answer, then the new end screen.

## 2026-12-27: black pieces without a white edge
- Reported by the owner: the white outline of the black pieces looked bad on the light squares.
- Done: black pieces now have a black edge, like the white pieces. Thin white lines remain only inside them, to show their details.
- How it was checked, and by whom: the AI ran 98 unit tests and the build, and viewed all six black pieces on light, dark, lime, pale pink and strong pink squares in a desktop browser, plus one real position at 390 x 760. Not tried on the phone.

## 2026-12-27: end screen
- Asked: a new screen after the last puzzle with how many were solved on the first try and what returns tomorrow.
- Done: after the last puzzle, "See your result" opens the end screen. It shows the score very large, one square for each puzzle (standing piece on lime for first try, fallen piece on pink for not), and every puzzle that comes back tomorrow. If all were solved on the first try, the top turns lime and the pawn becomes a queen. Leaving a session early still goes straight to Home.
- Decided: the list shows only the move played, not the best move as in Stitch, because that would give away tomorrow's puzzles. No streak and no accuracy label. The list uses the same schedule as Home, so it also includes puzzles that were not in this session.
- How it was checked, and by whom: the AI ran 98 unit tests and the build. In a desktop browser at 390 x 760 and 360 x 640, on a copy of the real games: a full session of 9 with 1 solved on the first try and 8 returning tomorrow, and a perfect session of 1 with nothing returning tomorrow (its dates were changed in the copy). Home showed the matching text afterwards. Not tried: a session of more than 10 puzzles, the reduced motion setting and the phone.
- Next: owner reviews the end screen, then the game screen.

## 2026-12-27: thinner board arrows
- Reported by the owner: the black arrow on the board was too thick.
- Done: both arrows, black and pink, are now a little over half as thick (5 instead of 9).
- How it was checked, and by whom: the AI ran 98 unit tests and the build, and viewed both arrows on one real position in a desktop browser at 390 x 760. Not tried on the phone.

## 2026-12-27: the better move comes first
- Reported by the owner: "Show the answer" opened on the blunder instead of the answer. That followed the order in the brief.
- Decided by the owner: better move first. The order is now the same whether the puzzle was solved or not: better move, what went wrong, why. The button to the second step says "See what went wrong" instead of "See the reply".
- How it was checked, and by whom: the AI ran 98 unit tests and the build, and went through the three steps and back on one real blunder in a desktop browser at 360 x 640. Not tried on the phone.

## 2026-12-27: pieces play the move instead of arrows
- Reported by the owner: the arrow looked bad, and the lime squares did not stand out on the lime screen.
- Decided by the owner, from drawn options: the piece plays the move, on a black screen.
- Done: there are no arrows on the board any more. On the better move step the piece slides to its new square; the old square is pale lime and the new one bright lime. On the next step the opponent's reply plays by itself in pink. Tapping a move in the line plays that move. The better move screen is black with a lime headline and lime piece. If the owner found the best move, it stays on the board and is not played twice. With the reduced motion setting, pieces jump without sliding.
- How it was checked, and by whom: the AI ran 98 unit tests and the build. In a desktop browser at 390 x 760, on a copy of the real games, it went through one blunder: all three steps, tapping moves forward and backward, and solving it with the best move. The slide itself was only checked by its start and end. Not tried: the reduced motion setting and the phone.

## 2026-12-27: game screen redesign
- Asked: redesign the game screen too, as the fifth screen. It is not in Stitch.
- Done: black top with the blunder count very large, or "Find my blunders" before the check, or "No blunders in this game" in lime. One lime button reviews every blunder not reviewed yet, worst first. The board goes edge to edge. All moves are in one line below it that slides sideways, with blunders in pink; the last-move squares turn pink on a blunder. Icon buttons for first, back, next, last and flip. The blunder list shows the win chance before and after, like 81% → 20%, instead of "Lost 61 points". The back button moved to the top left.
- Removed: the two player name lines (the opponent is at the top) and the tall move list.
- How it was checked, and by whom: the AI ran 98 unit tests and the build. In a desktop browser at 390 x 760 and 360 x 640, on a copy of the real games: a game with 8 blunders, one with none, a pasted game without the owner's name, a full check of that short game, reviewing the rest, going back, the move line, flip, the arrow keys and cancelling a check. Not tried: a failed check and the phone.
- What went wrong: the pink mark first removed a class the board library needs, so the board fell apart on a blunder. Found while testing and fixed. On the small phone, white text ran over the white knight; the piece is now smaller.
- Next: owner reviews all five screens.

## 2026-12-27: redesign published
- Done: the owner approved all five screens and asked to commit and publish. Commit 5f07a0d is live on GitHub Pages.
- How it was checked, and by whom: the AI opened the published page in a desktop browser at 390 x 760. The new version and all three fonts loaded, and a short pasted game was checked for blunders and reviewed up to the better move. Not tried on the phone, and not with games saved by the earlier published version.
- Next: owner tries it on the phone: the speed of the piece slide, the colours in daylight, the buttons under the thumb. Then step 7, when they say so.

## 2026-12-27: play out both lines and test your own moves
- Asked: the owner shared two AI chats about one of their blunders. ChatGPT, without an engine, invented a defender and a pin and then approved a losing recapture. Claude, with an engine, showed why it loses. The owner wanted to see how the best move plays out too, and approved building both.
- Done: the better move step now has the same row of moves as the mistake step, so the best line can be played out. On both steps the owner can move a piece for either side; the engine plays its best answer and the screen shows the win chance. "Back to the expected moves" returns to the line. Moves the owner tries are marked grey, so lime still means best and pink still means danger. No AI is used, and `SETTINGS` did not change.
- Decided: no AI chat. The engine answers "what if", because the check on AI text finds invented moves and pieces but not wrong ideas.
- How it was checked, and by whom: the AI ran 100 unit tests (2 new) and the build. In a desktop browser at 360 x 640, on a copy of the owner's real blunder: both lines, 24... Bxf6 (answered by 25. Nxe4+, win chance 0%), 24. Kf2 after the best move (answered by Nxd1+, 98%), going back, and the puzzle screens. On made-up games: a promotion, a checkmate, and a failed engine followed by a retry. One screen was viewed at 390 x 760. Not tried: the phone, a stalemate, and the reduced motion setting.
- What went wrong: the extra row first made the page up to 20 pixels too tall on the small screen. On screens shorter than 700 pixels the top bar and the board are now slightly smaller.
- Next: owner tries it on the phone, mainly the waiting time for an answer. Not committed or published yet.

## 2026-12-27: the old mistake as a ghost move
- Asked by the owner: show the move they played on the guess screen as a "ghost".
- Done: while guessing, the two squares of the old move are pink and a faded copy of the piece stands where it went. On a capture the ghost is a small pink badge at the corner, so the piece it took stays readable. It disappears once a guess is made or the answer is shown.
- How it was checked, and by whom: the AI ran 100 unit tests and the build. In a desktop browser at 390 x 760 and 360 x 640: a capture (the owner's 23... Qxb7) and a quiet pawn move, playing the same mistake again by clicking on the badge, trying again, and showing the answer. Not tried on the phone.
- What went wrong: the first version of the capture ghost was a faded small queen that got lost in the white knight.
- Next: owner reviews it. Not committed or published yet.

## 2026-12-27: playable lines, own moves and ghost published
- Done: the owner asked to commit and publish. Commit c40d32c is live on GitHub Pages.
- How it was checked, and by whom: the AI opened the published page in a desktop browser at 390 x 760 and ran a short made-up game: finding the blunder, the ghost move, the best line, and trying a move by hand. Not tried on the phone.
- Next: owner tries it on the phone: the waiting time after trying a move, and whether the small ghost badge is readable.

## 2026-12-27: step 7, install and offline (PWA)
- Asked: make the app installable on Android with its own name and icon, and usable offline, including the engine.
- Done: a web manifest, icons (the lime knight on black, drawn from the app's own piece) and a small service worker, `src/sw.js`. The build fills it with the list of files, so the app, fonts, engine and engine test page are all kept on the device after the first visit.
- Decided: no `vite-plugin-pwa`, although the tech design named it. It supports the installed Vite 8, but it brings Workbox with it, and this app only needs one short file. No dependency was added.
- Decided: a new version downloads in the background and waits. Home then shows "A new version is ready. Update now". Without a tap it starts the next time the app is fully closed and opened. It never reloads by itself. Each file is checked against a hash, so a half-published release is refused and tried again later. `scripts/deploy.sh` now publishes the exact bytes, because Git was changing line endings.
- How it was checked, and by whom: the AI ran 103 unit tests (3 new) and the build. In headless desktop Edge with an empty profile, at 390 x 760 under `/imchess/`: going from the published version to this one kept the saved game and username; the browser reported no install problems; with the server closed the app opened, a pasted 7-move game was analyzed and the engine test page started; a new version did not disturb an open guess screen, and arrived both with "Update now" and by closing and reopening; a mixed release was refused and the app kept working. Chess.com answered (200) and was not cached. The Gemini address answered without a key (403) and was not cached.
- Not checked: the phone, the real install and icon on the home screen, a full-length game offline, a real puzzle session during an update, and AI explanations with a key.
- What went wrong: the desktop app's built-in browser could not register the service worker, so the checks moved to Edge. Chess.com refused the headless browser, which first looked like a fault in the service worker; the same call failed without it, and worked in both cases with a normal browser name.
- Next: not committed or published yet. Owner decides, then tries it on the phone.

## 2026-12-27: install and offline published
- Done: the owner asked to commit and publish. Commit 0e1bf26 is live on GitHub Pages.
- How it was checked, and by whom: the AI ran 103 unit tests and the build, then opened the published page in headless desktop Edge with an empty profile. The browser reported no install problems and all 16 files were stored. With the network switched off in the browser, the app opened and found the blunder in a pasted 7-move game. Not tried on the phone.
- What went wrong: the first offline analysis check timed out, because the test had no username and never chose a side. With a username it passed.
- Next: owner installs it on the phone and checks the name, icon, saved games, and a full game in airplane mode. Then step 8, when they say so.

## 2026-12-27: step 7 confirmed on the phone
- Reported by the owner: installed on the Android phone with Brave. It opens full screen and works offline.
- What went wrong: the owner did not find "Install app" and expected an APK file. The AI warned, from old forum reports, that Brave might only add a shortcut with an address bar. On this phone it opened full screen.
- Not reported: how long a full game takes offline, how the icon looks, and an update arriving on the phone (there has been no newer release yet).
- Next: step 8, when the owner says so.

## 2026-12-27: step 8, demo mode and README
- Asked: let a visitor without a Chess.com account try the app on a few of the owner's real games, and write the README.
- Decided by the owner, from the AI's proposal: a 7-move loss (2 blunders), a 46-move win (6) and a 38-move loss as Black (6). The owner's username is left out too, because with it anyone could find the opponents in the owner's public games.
- Done: "Try the demo" on Home when there are no games, "Open the demo" below the list when there are. The three games ship already checked and contain only moves, result, time control and how the game ended; players are "You" and "Opponent 1" to "Opponent 3". The demo keeps its progress in memory only and never uses the storage code, so leaving it forgets everything. It makes no puzzles and does not offer the AI explanations. No dependency was added and `SETTINGS` did not change.
- Done: a README with four screenshots from the demo.
- How it was checked, and by whom: the AI ran 105 unit tests (2 new) and the build. In headless desktop Edge with empty profiles on a separate port, at 360 x 640 and 390 x 760: opening the demo, a wrong guess, the answer steps, opening all three games and leaving. At 360 x 640, with two saved games, one of them the same game as in the demo: saved data and Home were identical before and after, and the saved data again after using the demo with the network switched off. At 390 x 760, a full check of the three games in the browser found the same blunders, moves and lines as the shipped ones.
- Names: the AI searched the project files, the build and the git history of all branches for the 11 opponents in the owner's PGN files and for the owner's username. None found.
- PRD checks for v1, all met: 2 minutes per game (97.8 s, measured on the phone earlier); demo without an account; import by paste (checked today) and by Chess.com sync (used by the owner on the phone earlier, not run today); no duplicates; a game without blunders says so; a good second-best move is accepted; no made-up reason when no rule matches; pasted PGN analyzed offline; unfinished games refused.
- Not checked: the demo on a phone, a screen reader, and trying own moves inside the demo.
- What went wrong: the piece drawings turned out to be adapted from Colin M.L. Burnett's set, which was credited nowhere. Now credited in the README and in `pieces.ts`. The AI's first search for names had crashed without a clear error, so it was done again with a control word.
- Known limit: the moves are real, so someone who already knows the owner's Chess.com username could still match them.
- Next: not committed or published yet. Owner reviews the demo and the README.

## 2026-12-27: demo and README published
- Done: the owner asked to commit and publish. Commit ef720d6 is live on GitHub Pages.
- How it was checked, and by whom: the AI opened the published page in headless desktop Edge with an empty profile at 390 x 760. With the network on, and again with it switched off: a wrong guess, the answer, and an own move answered by the engine, all inside the demo. Nothing was stored. The README's four screenshots load from GitHub.
- Not checked: the demo on the phone, and the update arriving on the phone.
- Next: owner opens the installed app and looks for "A new version is ready" on Home. v1.1 only when the owner says so.

## 2026-12-27: step 8 confirmed on the phone
- Reported by the owner: step 8 is confirmed on the phone. No details were given.
- Not reported: whether the update came through "Update now" or by reopening the app, and whether the demo was tried offline on the phone.
- Next: v1 is complete. v1.1 starts after 10 reviewed games, when the owner says so.

## 2026-12-27: new icon, the i is a pawn
- Asked: brainstorm a logo. The owner liked "the i is a pawn", asked for a pink background, and chose lime on deep pink from four colour versions.
- Done: the lime knight on black is replaced by a lime pawn that is also the letter i, on the app's deep pink. `icon.svg` and the three PNG icons changed; no app code did.
- Decided: the pawn is wider and heavier than the first sketch, which looked thin at browser-tab size. Pink inside the app still only means a blunder; the opening screen stays black.
- How it was checked, and by whom: the AI looked at the icon at 192, 48, 24 and 16 pixels and in a round and a rounded crop, with the pawn inside Android's safe area. It ran 105 unit tests and the build, and all four files are in the offline list.
- Not checked: the phone, and whether similar logos already exist.
- Next: not committed or published yet. Owner decides, then looks at the icon on the phone.

## 2026-12-27: new icon published
- Done: the owner asked to commit and publish. Commit eec99a0 is live on GitHub Pages.
- How it was checked, and by whom: the AI downloaded the published page, manifest, service worker and all four icon files. They are identical to the local build.
- Not checked: the update arriving on the phone, and when the home screen icon changes.
- Next: owner taps "Update now" on Home and looks at the icon.

## 2026-12-27: v1.1 planned
- Asked by the owner: move on to the next blunder without going back, a real button for the answer, automatic checking of many games, and patterns across blunders. During the discussion they added a log of guesses and test moves, sync between phone and PC, an optional why screen and easier move buttons.
- Decided by the owner: five steps in this order: faster review, move log, sync through their own private GitHub repository, automatic checking, patterns with a report to paste into an AI. "No backend" is softened to "unless a real need shows up".
- What the AI got wrong: it treated "no backend" as settled for checking games, but the notes only show it discussed for AI explanations. It also first planned a backup file moved by hand, which the owner found annoying.
- Learned: the owner learns from moving pieces and seeing the engine's reply, not from the text on the why screen.
- How it was checked, and by whom: the AI checked that GitHub allows these requests from a web page. Real syncing is not tested. No app code changed.
- Next: step 1, when the owner says so.

## 2026-12-27: v1.1 step 1, faster review
- Asked by the owner: a next blunder button that does not end after three, a real button for the answer, a why screen that can be skipped, and stepping through moves without scrolling or tapping each one.
- Done: after "what went wrong" the main button goes to the next blunder. Tapping any blunder continues with the rest not reviewed yet, then with the next checked game. "Why?" is a small extra button. It shows only a proven reason or the AI; the material count is no longer shown. "Show the answer" is an outlined button.
- Done: the game screen has a smaller top, and the board and large back and next buttons fit on one screen. The answer steps have the same buttons under the board. Holding one keeps the moves going. The flip button moved to the top right.
- Decided by the AI: in the demo, "Why?" is hidden when there is no proven reason, because the demo has no AI and the screen would be empty.
- How it was checked, and by whom: the AI ran 106 unit tests (1 new) and the build. In headless desktop Edge with empty profiles, at 360 x 640 and 390 x 760: all 14 demo blunders across three games without going back; a pasted game checked and reviewed; a wrong guess; an own move answered by the engine; two saved games in a row with the reviews still stored after a reload; a puzzle. Holding to the end of a line and back, a single tap and the keyboard were checked too.
- Not checked: the phone, holding with a real finger, a screen reader, and the AI on the why screen.
- What went wrong: "Next blunder" first broke into two lines on the small screen, and the buttons covered the edge of the board during a check. Both fixed. "Back to the game" still takes two lines there. The README screenshots show the old buttons.
- Next: not committed or published yet. Owner tries it.

## 2026-12-27: new logo on Home
- Asked by the owner: Home should match the new icon.
- Done: the name at the top of Home now uses the lime pawn from the icon as its "i", and is slightly larger.
- Decided by the AI: no pink there, because pink inside the app only means a blunder.
- How it was checked, and by whom: the AI ran 106 unit tests and the build, and looked at Home at 360 x 640 and 390 x 760 in headless Edge with an empty profile. The heading is still named "imChess" for screen readers.
- Not checked: the phone, and Home with puzzles due.
- Next: not committed or published yet. It goes out with step 1.

## 2026-12-27: the pawn walks on Home
- Asked by the owner: Home starts with the pawn from the logo. It comes closer step by step from far away and becomes a queen. It plays on every visit to Home, and 4 to 5 seconds is fine; the owner decides when it gets annoying.
- Decided together: the queen is earned. With puzzles due, the lime pawn takes three steps and stops (3 seconds). When today's puzzles are done, it takes a fourth step and becomes a queen (4.7 seconds). With no puzzles yet, a white pawn stands still.
- Done: this replaces the knight on Home. The knight in the demo had no animation at all; it now moves in an L, two up and one across.
- What went wrong: the old Home knight did its sideways part mostly off the screen and too fast to see, so the owner saw only a drop. In the first version, the pieces touched the text in three states, and a leftover pawn showed behind the queen with reduced motion on. All fixed.
- How it was checked, and by whom: the AI looked at single frames of each state at 360 x 640 and 390 x 760 in headless Edge with made-up games: no puzzles, 1 due, 12 due, done, and done with reduced motion. The walk plays again after leaving the demo. 106 unit tests and the build pass.
- Not checked: how it feels at full speed, and how smooth it is on the phone.
- Next: not committed or published yet. It goes out with step 1.

## 2026-12-27: animation audit and seven fixes
- Asked by the owner: audit every animation, above all the hero sections, then fix all seven problems found.
- Found, by recording every frame: the pawn's steps looked like a zoom, because the lift was about 1 pixel; the queen ended shorter than the pawn; the queen appeared even with no puzzles done; the big number popped at the same time as the pawn; the arrow in "57% to 7%" shrank while the number counted at 390 pixels; arriving pieces started off the screen; the results piece moved too fast, and its row of squares had no time limit.
- Done: the pawn now hops 16 to 28 pixels and squashes when it lands. The queen is taller than the pawn. The number stands still. The arrow keeps its size. Arriving pieces start in view. The results piece takes 1 second, and all squares are in within 1.3 seconds.
- Decided: the queen shows only on a day a round of puzzles was finished and none are left, whatever the score. The day is kept in local storage (`imchess-practised`), apart from the games. On other days with nothing due, the pawn walks up and waits.
- How it was checked, and by whom: the AI ran 106 unit tests and the build. In headless Edge at 360 x 640 and 390 x 760 with demo games: finished a round, saw the queen on Home, still there after a reload, gone the next day (clock moved forward); no queen when nothing was due and nothing was done; a wrong guess, best move, what went wrong and results; nothing moves with reduced motion.
- Not checked: the phone, and the results row with 30 puzzles (the limit is calculated).
- Next: not committed or published yet. It goes out with step 1.

## 2026-12-27: v1.1 step 1 published
- Done: the owner asked to publish. Commit 11d5448 is live on GitHub Pages: faster review, the logo and walking pawn on Home, and the animation fixes.
- How it was checked, and by whom: the AI downloaded all 18 published files; they are identical to the local build. In headless Edge at 390 x 760 the live site opened offline, and the demo went from the last blunder of one game to the next game.
- Not checked: the update arriving on the phone, how holding a button feels, and how smooth the pawn is there.
- Next: owner taps "Update now" on Home and tries it. Then step 2, the move log, when the owner says so.

## 2026-12-27: pawn and queen lined up on Home
- Asked by the owner: the piece on Home felt off centre; check everything again.
- Found: the pawn ended 3 pixels from the screen edge, while the text and buttons keep 20. The queen was cut through a crown ball on the right.
- Done: the pawn and the whole queen now end 20 pixels from the edge, level with the button. The queen's size follows the screen width. The pawn on the empty Home is the same size as the others.
- Trade-off: to fit whole, the queen is smaller than before. At 360 pixels she is about as tall as the pawn, but wider.
- How it was checked, and by whom: the AI measured and looked at the pieces on Home, the demo, game, guess, best move, what went wrong and results at 360, 390 and 412 pixels wide in headless Edge. The other pieces run off the edge on purpose and were left alone. A full puzzle round, 106 unit tests and the build pass.
- Not checked: the phone.
- Next: not committed or published yet.

## 2026-12-27: aligned pawn and queen published
- Done: the owner asked to publish. Commit 9e7e038 is live on GitHub Pages.
- Decided by the AI: built from a clean copy of the commit, because the unfinished move log of step 2 was in the project folder. `scripts/deploy.sh` publishes whatever is in the folder, committed or not.
- What went wrong: the first push from that copy was refused, because it did not have this project's GitHub account settings. Pushing from the project folder worked.
- How it was checked, and by whom: 106 unit tests and the build passed in the clean copy. The AI downloaded all 18 published files; they are identical to that build. The live site opened offline in headless Edge.
- Not checked: the phone.

## 2026-12-27: v1.1 step 2, move log
- Asked by the owner: record guesses and the moves they test, for finding patterns later. They approved the plan first and chose to show nothing new in the app.
- Done: each guess (right or wrong) and each test move is saved once the engine has judged it, in reviews and in puzzles. An entry has the date, game, position, move and win chance; a guess also has the best move's win chance, and a test move the engine's reply. Guesses and test moves are marked as different kinds. Moves from the game itself are already in the saved games and are not copied.
- Not saved: a move whose check fails or is left before it ends, a move that only follows the line already shown, and anything in the demo.
- Decided: the log has its own database. Sharing the games database would have meant upgrading it, and an old version still open in another tab could then no longer read the games. The code that opens a database moved to `storage/db.ts` and is used for both.
- What went wrong: the first error message for a failed save took two lines and pushed the main button off the small screen. Now it is one short line.
- How it was checked, and by whom: the AI ran 106 unit tests (none new: the storage needs a real browser) and the build. In headless desktop Edge at 360 x 640 and 390 x 760, with throwaway profiles and four games stored by the live version: right and wrong guesses, test moves for both sides, a checkmate tried on the board, a puzzle, a failed save, a blocked database, leaving during a check, two new tabs saving at once, and the live version open beside the new one. The entries were the same after closing and reopening the browser. The games were unchanged except for the new reviews. The demo stored nothing. The AI also reviewed the whole change for bugs and security.
- Not checked: the phone, test moves in a game played as Black, and pawn promotions.
- Limit: clearing the browser's site data deletes the log and the games; there is no backup until sync.
- Next: not committed or published yet. Owner decides.

## 2026-12-27: v1.1 step 2 published
- Done: the owner asked to publish. Commit 242dd80, the move log, is live on GitHub Pages.
- How it was checked, and by whom: the AI downloaded all 18 published files; they are identical to the local build. On the live site in headless Edge at 390 x 760, with an empty profile, one made-up game and the network off, a wrong guess was saved and still there after a reload.
- Not checked: the update arriving on the phone.
- Next: owner taps "Update now" on Home. Then step 3, sync between phone and PC, in a new session when the owner says so.

## 2026-12-28: pawn and queen in line with the text on Home
- Asked by the owner: the pieces should be level with the hero text. The pawn felt too high, and so did the queen.
- Done: one rule. A piece is as tall as the text beside it and stands on the same line as the letters: the number when puzzles are due, otherwise the first three lines of the heading. The right edge stays level with the button. "Done for today" is now three lines, which leaves room for the whole queen.
- Trade-off: with 10 or more puzzles due the number is smaller, so the pawn is too. The queen is now as tall as the pawn, but wider.
- How it was checked, and by whom: the AI measured the text lines and the pieces in headless Edge at 360, 390 and 412 pixels wide; they match within 1 pixel. The walk, the promotion, a full puzzle round, reduced motion, the unit tests and the build pass.
- Not checked: the phone, and 100 or more puzzles due.
- Next: not committed or published yet.

## 2026-12-28: new pawn and queen placement published
- Done: the owner asked to publish. Commit 577a92a is live on GitHub Pages.
- How it was checked, and by whom: the AI downloaded all 18 published files; they are identical to the local build. The live site opened offline in headless Edge, and the demo went from one game to the next.
- Not checked: the phone.

## 2026-12-28: v1.1 step 3, sync between phone and PC
- Asked by the owner: sync through their own private GitHub repository. They got the plan first and asked to test every assumption before building.
- Tested first: the QR code reads back correctly at several sizes; the rule for combining puzzles gave the right result in 2,000 random runs with three devices; the real GitHub API answers a browser as expected for a wrong key, a missing repository, a 4.9 MB file and binary files. The owner tried a temporary camera test page on the phone: Brave's built-in reader read the code in 2.1 seconds.
- Changed by the tests: the shared file is zipped. Made-up data for 230 games was 1.2 MB unzipped and 0.1 MB zipped, and each upload sends the whole file.
- Done: "Sync phone and PC" on Home. The key is pasted on the PC; the phone scans a code shown there, or the key is pasted. Games, reviews, puzzles, AI explanations, the move log and the username go to one file. AI keys do not. A public repository and keys that are not fine-grained are refused.
- Decided: a sync never deletes a game, review or log entry. For a puzzle the latest practice wins; its day follows from the return date and the step, so saved games keep their shape. Saving a review now combines it with the stored result, because it used to replace everything saved for that game.
- New dependency, approved by the owner: `uqr`, which draws the code.
- What went wrong: in the AI's own review, every sync rewrote the whole move log. A separate AI security review found that a damaged file could harm saved reviews for good, and that scanning a stranger's code would have sent them every game. All fixed: the file is checked in detail, and the phone asks whether the GitHub account is right before anything is sent. The test's fake GitHub was also wrong twice, and one test helper was.
- How it was checked, and by whom: the AI ran 117 unit tests (11 new) and the build. In headless desktop Edge at 360 x 640 and 390 x 760, with throwaway profiles as phone and PC and a fake GitHub, 52 checks passed: 230 games stored by the live version, the same game changed on both while the phone was offline, a review arriving while a game was open, simultaneous writes, an expired key, no repository, a public one, a read-only key, a lost download, upload and answer, a damaged and a newer file, 10,000 log entries, and the demo.
- Not checked: a real key and saving to the real GitHub, the whole set-up on the phone, and the sync when leaving the app on Android.
- Limit: a game without the owner's name that is checked again for the other side can return to the first side after a sync.

## 2026-12-28: v1.1 step 3 published
- Done: the owner asked to publish. Commit a1184d0, sync between phone and PC, is live on GitHub Pages. The camera test page is gone again.
- How it was checked, and by whom: the AI downloaded all 18 published files; they are identical to the local build. In headless Edge at 390 x 760 the live site opened offline, and a made-up game went from one empty profile to another through a fake GitHub.
- Not checked: the update arriving on the phone, and a real key.
- Next: owner sets up sync on the PC, then scans the code with the phone. Then step 4, automatic checking, in a new session when the owner says so.

## 2026-12-28: v1.1 step 3 set up on both devices
- Asked by the owner: do the set-up for them, because it was a lot of work.
- Done: the AI created the private repository `imchess-data` and filled in GitHub's key form in the owner's browser. The owner created and pasted the key; the AI did not see it. The owner scanned the code with the phone.
- How it was checked, and by whom: the owner saw "Synced" on the phone. The AI counted, without printing names: 238 games, 2 checked games, 2 reviews and 2 puzzles, the same in the shared file and on the PC. The repository is private and the file holds no key. The real file is 0.15 MB.
- Not checked: reviews made on both devices with the real key, and entries in the move log (none exist yet).
- Learned: the set-up is too many steps to do by hand. It is needed once per device.
- Next: step 4, automatic checking, in a new session when the owner says so.

## 2026-12-28: sync moved to the bottom, new sync screens and README
- Asked by the owner: move sync to the bottom and update the README, with a preview of several designs first. From three designs they chose a mix of B (own full screens) and C (all steps on one page).
- Done: Home has a small "Sync (optional)" link below the games, which later shows the time of the last sync. It opens a screen with numbered steps; finished ones turn lime. The code and the camera get the whole screen. Pasting the key starts the check. If sync stops, Home says so in pink above the games.
- README: why there is no server, how sync works, a corrected sentence about where games are kept, credit for `uqr`, and four new screenshots.
- What went wrong: the AI's first version said "This PC is ready" for a key that could not write, and a phone could not scan a new key after the old one expired. A separate AI review found seven problems, among them: a key still being checked could turn sync back on after "Stop syncing", a read-only key replaced a working one, and two ways to reach a screen without any step. All fixed. The first new screenshots were taken in the middle of an animation and were retaken.
- How it was checked, and by whom: the AI ran 117 unit tests and the build. In headless desktop Edge, with throwaway profiles and a fake GitHub, 73 checks passed: the earlier ones adapted to the new screens, plus new ones for the problems above. It looked at the screens at 360 x 640, 390 x 760 and 1280 x 800.
- Not checked: the new screens on the phone, a real camera and a real key with them, and a screen reader.
- Known limit: step 1 turns lime when GitHub is opened, even if the repository was not created. The next step then says it cannot be found.
- Next: publish when the owner says so. Then step 4, automatic checking, in a new session.

## 2026-12-28: sync between any devices
- Asked by the owner: do not speak of a phone and a PC, but of two devices. The AI agreed: the sync never needed a phone and a PC, only the screens did, and two laptops would have got stuck.
- Done: setup first asks "This is my first device" or "I already sync on another device". The other device scans the code, or makes a second key for the same repository if it cannot scan. The README says the same.
- Decided: a second key instead of copying the first, so a key is never sent by chat or email, and a lost device can be cut off by deleting its key.
- Each key gets the date and time in its name, because the AI believes GitHub refuses two keys with the same name. That was not tested.
- How it was checked, and by whom: the AI ran 117 unit tests and the build, and 80 checks passed in headless desktop Edge with a fake GitHub. It looked at the screens at 360 x 640, 390 x 760 and 1280 x 800.
- Not checked: a real phone, a real camera and a real second key with these screens.

## 2026-12-28: new sync screens published
- Done: the owner asked to publish. Commit 9b02c32, the new sync screens and README, is live on GitHub Pages.
- How it was checked, and by whom: the AI downloaded all 18 published files; they are identical to the local build. In headless Edge at 390 x 760 the live site opened offline, and a made-up game went from one empty profile to another through a fake GitHub.
- Not checked: the update arriving on the owner's devices, and the new screens there.
- Next: step 4, automatic checking, in a new session when the owner says so.

## 2026-12-28: v1.1 step 4, automatic checking
- Asked by the owner: check the games by itself, so the PC can do the backlog and the phone gets the results through sync. They got measurements and a plan first, and changed the plan: no daily limit but every blunder, no limit of 30 games, and checking goes on while they practise.
- Measured first, on the owner's PC in real Edge windows: 21 to 23 seconds for the 38 and 46-move demo games in a normal window, mostly 22 to 40 when hidden or minimised. A minimised window kept its speed for more than 8 minutes. The blunders were the same each time; only the last decimal digit of some percentages differs between browser versions.
- Done: a line on Home to check all games, with progress, stop and continue. Newest first, saved after each game. Each device has its own switch, off at first; once on, it goes on when the app opens and includes new games. One tab works at a time. It syncs after 10 games and at the end.
- Done: one queue with every new blunder of all games, worst first.
- Changed rule, agreed by the owner: a blunder solved on the first try does not come back. Every missed one becomes a puzzle; before, the 3 worst of each game did, solved or not.
- Decided: categories, with the owner's patterns first in the queue, are step 5, because only 2 games were checked and there was nothing to sort yet.
- What went wrong: the AI's own review found that a second tab never noticed the work was done. A separate AI review found five more problems, among them games checked for the opponent before the username was known, which were never checked again, and no way to turn checking off after a failure. All fixed. Three browser tests failed once when too many ran at the same time; they passed with less load.
- How it was checked, and by whom: the AI ran 128 unit tests (11 new) and the build. In headless desktop Edge at 360 x 640 and 390 x 760, with throwaway profiles, 50 checks passed: games stored by the live version, stop, continue, reload and closing halfway, the same blunders as a single check, practising during checking (a guess was judged in 2.4 and 3.5 seconds), two devices checking the same 23 games with a fake GitHub (3 uploads), two tabs, full storage, a broken engine, and the demo. The security review found nothing.
- Not checked: the phone (speed while practising, heat, battery), a hidden window for hours, a PC going to sleep, and real GitHub.
- Limit: a game stopped halfway starts again from its first move. A game open on the screen does not show a result that arrives in the background until it is opened again.
- Next: not committed or published yet. Owner decides.

## 2026-12-28: v1.1 step 4 published
- Done: the owner asked to publish. Commit 8f45c4f, automatic checking, is live on GitHub Pages.
- How it was checked, and by whom: the AI downloaded all 18 published files; they are identical to the local build. In headless Edge at 390 x 760, with an empty profile and the network off, the live site checked two pasted games by itself and gave the demo game the same blunders as before.
- Not checked: the update arriving on the owner's devices, and the phone.
- Next: owner updates the PC, checks all games there and lets them sync to the phone. Then step 5, patterns, in a new session when the owner says so.

## 2026-12-28: all games checked on the PC
- Asked by the owner: do the check on the PC for them. The AI updated the app in the owner's browser and pressed "Check all".
- Result: all 238 games are checked, in less than an hour. 496 blunders, about 2 per game; 494 are new. The 2 earlier reviews are still there.
- How it was checked, and by whom: the AI counted the stored games, without printing names. The app reported a finished sync with the real GitHub repository afterwards.
- Not checked: the results arriving on the phone.
- Next: owner opens the app on the phone. Then step 5, patterns, in a new session.

## 2026-12-28: two colour modes and a new top of Home
- Asked by the owner: replace lime and black, which looked too much like Chess.com, and the tall top of Home with its badly placed piece. They chose the colours, the composition and the motion from prototypes first.
- Done: Light (marigold and aubergine) and Dark (dusk) on every screen, from one list of roles in `src/style.css`. The choice is kept on the device. The app icon is a gold pawn on red.
- Done: a lower top of Home with big text and a large dark piece cut off by the edge. The pawn hops in when the app opens, its head grows into the puzzle screen, and after a round it jumps out and lands as the queen. With reduced motion these are short fades.
- What went wrong: at first the text touched the pawn's head in several states, and the queen could appear when the saved games could not be read. Both fixed. The owner disliked two versions of the colour switch; the next entry replaces it.
- How it was checked, and by whom: the AI ran 128 unit tests and the build. In headless Chromium, with the demo games, it looked at Home and 21 other views in both modes at 360 x 640, 390 x 760 and 1280 x 800, and measured text contrast. A program read the sync code from the screenshots in both modes. The unit tests were not run again after the last change of the switch.
- Not checked: the phone, the camera screen, and a screen reader.

## 2026-12-29: Home redesigned
- Asked by the owner: discuss every part of Home, then build it. They agreed to each part from a live mockup, one at a time, and turned down several games lists and a grain texture before.
- Done, top: one main button at a time (Solve, Review or Get new games), a large number, and a faint chessboard behind it. The button now always covers the pawn's foot.
- Done, games: cards with the piece moved in the worst blunder sticking out, six at first on a phone and twelve on a computer. Time controls are no longer shown, only stored.
- Done, new games: the app gets them by itself when it opens, and again when it is resumed after 30 minutes. It says something only when games arrive.
- Done, the rest: a "..." menu with three pawns for the colours, one place for messages, a new first screen, and two sides on a computer.
- What went wrong: three checks failed because the tests themselves pressed a hidden button, looked too early, or did not wait for the page. They passed after the tests were corrected. The AI's own review found a message that said "No new games" although some had arrived; fixed.
- How it was checked, and by whom: the AI ran 131 unit tests and the build. In headless Chromium, with example games and a pretend Chess.com, 20 checks of Home passed, and a full round of puzzles up to the queen. It looked at Home in both modes at 360 x 640, 390 x 760 and 1280 x 800, and measured the contrast of the red message.
- Not checked: the phone (smoothness, the keyboard over the name field, the back button closing the menu), real Chess.com games, real sync, the "New version ready" message, a screen reader, and long names beside a piece in the app itself.
- The README screenshots still show the old colours.
- Next: not committed or published. The owner tries it and decides. Then the other pages, each in its own new session. Step 5, patterns, waits until the redesign is finished.

## 2026-12-29: redesigned Home published
- Done: the owner asked to publish. Commit a392d0f, both parts of the redesign, is live on GitHub Pages.
- How it was checked, and by whom: the AI downloaded all 18 published files; they are identical to the local build. In headless Chromium at 390 x 760, with an empty profile, the live site opened online and offline, and the demo showed its three games.
- Not checked: the update arriving on the owner's devices, and the phone.
- Next: the owner tries Home on the phone. Then the next page, in a new session.
