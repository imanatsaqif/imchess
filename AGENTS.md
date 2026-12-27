# imChess

Personal Android PWA that reduces the owner's chess blunders.
Start with `MEMORY.md`. Read `docs/PRD-imChess-MVP.md` and `docs/TechDesign-imChess-MVP.md` before changing code.

## Rules
- After each step, add an entry to `docs/BUILD-LOG.md`, using only what really happened.
- The goal is fewer blunders. Fun features are fine if they do not delay v1; challenge anything that would, and say why.
- Build one step of the build order at a time; verify it before the next.
- Each step or phase gets its own new session, one after another.
- Everything stays free and on-device, except the optional AI explanations (owner approved): only the position and moves go to a free AI service, with the owner's own key; and, from v1.1 step 3, sync through the owner's own private GitHub repository (owner approved). No backend unless a real need shows up and the owner agrees. No app accounts, paid services or analytics.
- Never read, print, log or commit an AI key or a GitHub key.
- Never analyze an unfinished game.
- Never invent an explanation; the app's own reasons show none if no rule matches. AI text must pass `readAnswer` and be labelled as AI.
- Keep `domain/` free of UI and browser APIs, with unit tests.
- Call Chess.com serially. Do not use its branding.
- Ask before adding a dependency or going beyond the current version.
- Report what changed, what was checked, and what was not.

## Current state
Steps 1 to 8 are done, live and confirmed on the phone. Steps 1 to 6: (engine timing, PGN paste and board, blunder detection, guess-then-check, Chess.com sync and storage, puzzles), plus short reasons with a fallback (`domain/fallback.ts`). Blunder detection uses fixed node counts, never time, so results repeat; keep it that way. Confirmed on the phone: 97.8 s for a 35-move game. Do not change `SETTINGS` without asking: it changes the counts and the baseline. Reasons must be provable from the board and the engine line (`domain/reasons.ts`). AI explanations: `domain/coach.ts` (prompt with board facts, answer check) and `services/ai.ts` (model order, backup). Puzzle schedule: `domain/review.ts`. The Black & Lime redesign is done on all screens; tokens and board styles are in `src/style.css`, piece drawings in `src/components/pieces.ts`, fonts in `src/fonts/`. Lime means best move or main action, pink means blunder (exceptions: the app icon, a lime pawn "i" on pink, and the same lime pawn in the name on Home). The queen on Home is earned: only on a day a round of puzzles was finished (`earned` in `App.vue`). On the answer steps the owner can try moves for either side and the engine replies (`tryMove` in `GuessBlunder.vue`). Never bind a changing class to `ChessBoard`: it removes the board library's own. Step 7 (PWA) is live and confirmed on the phone (Brave, full screen, offline): `src/sw.js` (its file list is filled in by `vite.config.js`), `src/services/update.ts`, `public/manifest.webmanifest`. A new version waits for "Update now" on Home or a full close; never reload by itself. The built-in browser pane could not run the service worker; test it in real Edge or Chrome. Demo: `src/components/DemoGames.vue` and `src/demo/` (three real games, already checked, no identifying data). It lives in memory only; never let it import `storage/`, and check its games again if `SETTINGS` ever change. v1 ends here. The v1.1 plan is approved (five steps in the PRD); start each step only when the owner says so. Step 1 (faster review) is live, not yet confirmed on the phone: "Why?" is optional, `nextToReview` in `domain/review.ts` finds the next game, and `HoldButton.vue` steps through moves while held. Step 2 (move log) is live, not yet confirmed on the phone: guesses and test moves go to their own database, `imchess-log` (`storage/log.ts`, shape in `domain/log.ts`), so the games database is never upgraded for it. Test moves never count as mistakes; game moves stay in the saved games and are not copied. Never save Vue deep proxies to IndexedDB; use shallow refs. Stored games live in IndexedDB (`storage/games.ts`); never change their shape without keeping existing data. Test Chess.com calls from a browser: it refuses curl.
Check with `npm test` and `npm run build`. The engine test page is `engine-test.html`.
Publish with `sh scripts/deploy.sh`. `MEMORY.md` and the PRD are local only; never commit them.
