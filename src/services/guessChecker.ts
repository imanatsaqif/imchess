import { SETTINGS, type Evaluation } from '../domain/analysis'
import { Engine } from './engine'

export type GuessChecker = { evaluate: (moves: string[]) => Promise<Evaluation>; stop: () => void }

/** Keeps one engine ready while practising. Evaluations run one at a time and are remembered. */
export function createGuessChecker(): GuessChecker {
  const known = new Map<string, Promise<Evaluation>>()
  let engine: Engine | undefined
  let queue: Promise<unknown> = Promise.resolve()

  const run = async (moves: string[]) => {
    try {
      if (!engine) {
        engine = new Engine('./engine/stockfish-19-lite-single.js')
        await engine.init()
      }
      // A clean start each time, so the same guess always gets the same answer.
      await engine.newGame()
      return await engine.search(moves, { nodes: SETTINGS.deepNodes })
    } catch (e) {
      // Start again with a new engine next time.
      engine?.stop()
      engine = undefined
      known.delete(moves.join(' '))
      throw e
    }
  }

  let stopped = false
  return {
    evaluate(moves) {
      const key = moves.join(' ')
      const found = known.get(key)
      if (found) return found
      const result = queue.then(() => {
        if (stopped) throw new Error('stopped')
        return run(moves)
      })
      queue = result.catch(() => {})
      known.set(key, result)
      return result
    },
    stop() {
      stopped = true
      engine?.stop()
    },
  }
}
