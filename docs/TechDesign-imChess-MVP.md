# Technical design

## Stack
- Vue 3, Vite, Pinia, TypeScript
- chess.js (rules, PGN), @lichess-org/chessground (board)
- `stockfish` npm package, **lite single-threaded** build in a Web Worker (works on static hosting without special headers)
- IndexedDB, a small hand-written service worker (`src/sw.js`)
- Vitest, Playwright
- Hosting: GitHub Pages (free, HTTPS)

License: Stockfish and chessground are GPL, so the project is GPL-3.0.

## Modules
- `services/chesscom`: archives list, then monthly games, one request at a time
- `services/engine`: UCI wrapper, one analysis at a time
- `domain/analysis`: find blunders (pure functions)
- `domain/reasons`: rule-based explanations
- `domain/coach`, `services/ai`: optional AI explanations, grounded in engine lines and board facts
- `domain/review`: puzzle scheduling
- `domain/sync`, `services/github`: optional sync through one zipped file in the owner's private GitHub repository
- `storage`: games with their blunders and reviews (`imchess`); guesses and test moves in a separate database (`imchess-log`)

## Blunder detection (starting assumptions, tune on real games)
- Search by nodes, not time, so the same game always gives the same count: 50,000 per position, then 400,000 on candidates (drop of 10 or more).
- Convert engine score to win chance; check only the owner's moves.
- Blunder: win chance drops by 20 points or more. Keep the 3 largest.
- A guess passes if it loses less than 5 points against the best move.
- Fast first pass on all moves, deeper pass on candidates.

## Reason rules (v1)
Allows mate, leaves a piece undefended, allows a fork, misses a free piece. Otherwise no reason.

## Puzzle schedule
Due after 1, 3, 7, 21 days. A wrong answer resets to 1. Only blunders missed at the first try become puzzles; one solved at once is stored as learned.

## Automatic checking
`services/autoCheck` runs the same single-game check over all stored games, newest first, one tab at a time, and saves after each game. A stopped game starts again from its first move, because a half-finished engine search could give other results.

## Risks
- Analysis speed and battery on the phone: unmeasured, test this first.
- Browser storage can be cleared; the sync file is the backup once sync is set up.
- Chess.com data can lag, so paste PGN is required.

## Build order
1. Spike: deploy a minimal page to GitHub Pages, run Stockfish on the phone and time one full game with a few engine time settings, noting time and results for each.
2. PGN paste and board.
3. Blunder detection with tests.
4. Guess-then-check screen.
5. Chess.com sync and storage.
6. Puzzles.
7. PWA and deploy.
8. Demo mode (real games, opponent names removed) and README.
