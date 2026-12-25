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
Steps 1 and 2 are done (engine timing, PGN paste and board). Engine setting: 0.5 s per position, then 2 s on candidate blunders. Next: step 3, blunder detection, only when the owner says so.
Check with `npm test` and `npm run build`. The engine test page is `engine-test.html`.
Publish with `sh scripts/deploy.sh`. `MEMORY.md` and the PRD are local only; never commit them.
