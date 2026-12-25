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
Step 1 is measured on the phone and passes (see the build log). Next: owner approves the engine setting, then step 2 (PGN paste and board).
Publish with `sh scripts/deploy.sh`. `MEMORY.md` and the PRD are local only; never commit them.
