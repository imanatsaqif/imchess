# imChess

A chess app that turns the blunders in your own finished games into practice.

**[Try it](https://imanatsaqif.github.io/imchess/)**: tap "Try the demo". No Chess.com account is needed.

| Pick a game | Find a safer move | See the better move | See what went wrong |
|---|---|---|---|
| ![Three demo games with their number of blunders](docs/screenshots/demo.png) | ![A board asking for a safer move than Qf3](docs/screenshots/guess.png) | ![The better move, Nc3, played on the board](docs/screenshots/best.png) | ![The win chance falls from 57% to 7% after Qf3](docs/screenshots/punish.png) |

## Why

I play on Chess.com and blunder in every phase of the game. I built imChess for one goal: fewer blunders. Instead of showing the answer straight away, it first asks me to find a safer move.

## What it does

1. Gets your finished games from Chess.com by username, or from a pasted PGN. Unfinished games are refused, to keep play fair.
2. Checks every move you made with Stockfish, on your own device. A blunder is a move that costs at least 20 points of win chance.
3. Shows the position before each blunder and asks for a safer move. A good move passes even if it is not the engine's first choice.
4. Plays out the better move and the opponent's reply. You can move pieces to test your own ideas, and the engine answers.
5. Gives a short reason when a rule can prove one from the board and the engine's line. Otherwise it shows only plain facts.
6. Checks all your games by itself, newest first, while the app is open, and puts every blunder in one list, worst first.
7. Brings the blunders you miss back as puzzles after 1, 3, 7 and 21 days.

It installs as an app and works offline after the first visit, except for getting games from Chess.com and the optional AI explanations. There is no server of my own, no account and no tracking. Games and progress stay in your browser, unless you turn on sync.

The AI explanations are off until you add your own Gemini or OpenRouter key. Only the position and moves are sent. The demo does not use them.

The demo has three of my real 10-minute games. Opponent names, ratings, dates and links are removed.

## Why there is no server

The engine runs on your own device, so nothing has to be sent anywhere to find a blunder. A server would mean accounts, costs and other people's data, and it would not reduce a single blunder.

I still needed my games on two devices, with a backup. So sync is optional and uses one file in your own private GitHub repository:

- You can review on any of your devices, also offline. Everything is combined, and nothing is deleted.
- The key you make on GitHub reaches that one repository only. Another device scans a code to get it, or uses its own key.
- A public repository is refused, because games contain real names.

You need a GitHub account for it. Everything else works without one.

## Built with AI

I direct, decide and test; an AI (Claude Code) writes the code. The [build log](docs/BUILD-LOG.md) records each step: what I asked for, what went wrong, including the AI's mistakes, how it was checked and by whom, and what was not checked. For example, before sync went live, a separate AI security review found that scanning a stranger's code would have sent them every game. The app now asks whether the account is yours first. The [technical design](docs/TechDesign-imChess-MVP.md) has the main choices.

## Run and test

You need Node.js.

```sh
npm install
npm run dev      # start the app
npm test         # unit tests
npm run build    # type check and build into dist/
npm run preview  # serve the build, including offline support
```

Built with Vue 3, TypeScript and Vite. The chess logic and the rules for combining two devices are in `src/domain/`, which has no UI or browser code and is unit tested.

## License and credits

imChess is licensed under [GPL-3.0](LICENSE).

- [Stockfish](https://github.com/official-stockfish/Stockfish), through [Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3.0): the engine
- [chessground](https://github.com/lichess-org/chessground) by Lichess (GPL-3.0): the board
- Chess pieces adapted from the set by Colin M.L. Burnett (GPL), as shipped with chessground
- [chess.js](https://github.com/jhlywa/chess.js) (BSD-2-Clause): the rules of chess
- [uqr](https://github.com/unjs/uqr) (MIT): draws the code for sync
- Win chance formula: published by Lichess
- Fonts: Instrument Sans, Wix Madefor Display and Source Code Pro (SIL Open Font License, texts in `src/fonts/`)

imChess is not affiliated with Chess.com or Lichess.
