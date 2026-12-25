export type Color = 'white' | 'black'

/** Engine score for the side to move. "mate 0" means the side to move is checkmated. */
export type Score = { type: 'cp' | 'mate'; value: number }

/** line: the engine's expected moves in UCI, starting with best. */
export type Evaluation = { score: Score; best?: string; line?: string[] }

/** Evaluates the position after the given UCI moves, searching a fixed number of nodes. */
export type Search = (moves: string[], nodes: number) => Promise<Evaluation>

export type Blunder = {
  /** Index of the move in the game, from 0. */
  ply: number
  /** The owner's win chance (0-100) before and after the move. */
  before: number
  after: number
  drop: number
  /** The engine's preferred move, in UCI. */
  best?: string
  /** How the opponent could answer the blunder, in UCI. */
  punishment: string[]
  /** The engine's expected moves from the best move on, in UCI. */
  bestLine: string[]
  /** Set when the opponent can force checkmate in this many moves. */
  mateIn?: number
  /** Set when the owner could have forced checkmate in this many moves. */
  missedMateIn?: number
}

/**
 * Work is limited by nodes (positions searched), never by time, so the same game always gives the
 * same blunders on any device. Changing any value here changes the counts: recount the baseline.
 */
export const SETTINGS = {
  /** A blunder loses at least this many points of win chance. */
  blunder: 20,
  /** Smaller drops from the quick pass also get a second look, because quick scores are noisy. */
  candidate: 10,
  quickNodes: 50_000,
  deepNodes: 400_000,
  /** Limits per pass. Long games get fewer nodes per position. */
  quickTotal: 4_000_000,
  deepTotal: 8_500_000,
}

/** Win chance (0-100) for the side to move. Same curve Lichess publishes. */
export function winChance(s: Score): number {
  if (s.type === 'mate') return s.value > 0 ? 100 : 0
  return 100 / (1 + Math.exp(-0.00368208 * s.value))
}

const lineOf = (e: Evaluation) => e.line ?? (e.best ? [e.best] : [])

/** Compares the position before a move (owner to move) with the one after it (opponent to move). */
export function judgeMove(ply: number, played: string, before: Evaluation, after: Evaluation): Blunder {
  const from = winChance(before.score)
  const to = 100 - winChance(after.score)
  // The engine's own first choice is never a mistake; any drop there is search noise.
  const drop = before.best === played ? 0 : Math.max(0, from - to)
  return {
    ply, before: from, after: to, drop,
    best: before.best,
    bestLine: lineOf(before),
    punishment: lineOf(after),
    mateIn: after.score.type === 'mate' && after.score.value > 0 ? after.score.value : undefined,
    missedMateIn: before.score.type === 'mate' && before.score.value > 0 ? before.score.value : undefined,
  }
}

/** Largest drop first; equal drops keep game order. */
export const worst = (blunders: Blunder[], count = 3) =>
  [...blunders].sort((a, b) => b.drop - a.drop || a.ply - b.ply).slice(0, count)

export type Progress = { stage: 'quick' | 'deep'; done: number; total: number }

/** Finds every blunder by one side, in game order. */
export async function findBlunders(
  moves: string[],
  side: Color,
  search: Search,
  onProgress: (p: Progress) => void = () => {},
): Promise<Blunder[]> {
  const own = moves.map((_, i) => i).filter((i) => i % 2 === (side === 'white' ? 0 : 1))

  const evaluate = async (stage: Progress['stage'], plies: number[], limit: number, total: number) => {
    const positions = [...new Set(plies.flatMap((p) => [p, p + 1]))]
    const nodes = Math.min(limit, Math.floor(total / positions.length))
    const found = new Map<number, Evaluation>()
    for (const n of positions) {
      onProgress({ stage, done: found.size, total: positions.length })
      found.set(n, await search(moves.slice(0, n), nodes))
    }
    return plies.map((p) => judgeMove(p, moves[p], found.get(p)!, found.get(p + 1)!))
  }

  if (!own.length) return []
  const quick = await evaluate('quick', own, SETTINGS.quickNodes, SETTINGS.quickTotal)
  const candidates = quick.filter((b) => b.drop >= SETTINGS.candidate).map((b) => b.ply)
  if (!candidates.length) return []
  const deep = await evaluate('deep', candidates, SETTINGS.deepNodes, SETTINGS.deepTotal)
  return deep.filter((b) => b.drop >= SETTINGS.blunder)
}
