# imChess

Personal Android PWA that reduces the owner's chess blunders.
Start with `MEMORY.md`. Read `docs/PRD-imChess-MVP.md` and `docs/TechDesign-imChess-MVP.md` before changing code.

## Rules
- After each step, add an entry to `docs/BUILD-LOG.md`, using only what really happened.
- The goal is fewer blunders. Fun features are fine if they do not delay v1; challenge anything that would, and say why.
- Build one step of the build order at a time; verify it before the next.
- Everything stays free and on-device. No backend, accounts, paid services or analytics.
- Never analyze an unfinished game.
- Never invent an explanation; show none if no rule matches.
- Keep `domain/` free of UI and browser APIs, with unit tests.
- Call Chess.com serially. Do not use its branding.
- Ask before adding a dependency or going beyond the current version.
- Report what changed, what was checked, and what was not.

## Current state
Steps 1 to 5 are done (engine timing, PGN paste and board, blunder detection, guess-then-check, Chess.com sync and storage), plus short reasons with a fallback (`domain/fallback.ts`). Blunder detection uses fixed node counts, never time, so results repeat; keep it that way. Confirmed on the phone: 97.8 s for a 35-move game. Do not change `SETTINGS` without asking: it changes the counts and the baseline. Reasons must be provable from the board and the engine line (`domain/reasons.ts`). Next, only when the owner says so: step 6, puzzles. Stored games live in IndexedDB (`storage/games.ts`); never change their shape without keeping existing data. Test Chess.com calls from a browser: it refuses curl.
Check with `npm test` and `npm run build`. The engine test page is `engine-test.html`.
Publish with `sh scripts/deploy.sh`. `MEMORY.md` and the PRD are local only; never commit them.
