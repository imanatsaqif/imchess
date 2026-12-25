import { findBlunders, type Blunder, type Color, type Progress } from '../domain/analysis'
import type { Game } from '../domain/pgn'
import { Engine } from './engine'

export type Analysis = { result: Promise<Blunder[]>; cancel: () => void }

/** Runs the on-device engine over one finished game. */
export function analyzeGame(game: Game, side: Color, onProgress: (p: Progress) => void): Analysis {
  const engine = new Engine('./engine/stockfish-19-lite-single.js')
  let lock: WakeLockSentinel | undefined
  const run = async () => {
    try {
      lock = await navigator.wakeLock?.request('screen').catch(() => undefined)
      await engine.init()
      return await findBlunders(game.moves.map((m) => m.uci), side, (m, nodes) => engine.search(m, { nodes }), onProgress)
    } finally {
      engine.stop()
      lock?.release().catch(() => {})
    }
  }
  return { result: run(), cancel: () => engine.stop() }
}
