export type Color = 'white' | 'black'

/** Engine score for the side to move. "mate 0" means the side to move is checkmated. */
export type Score = { type: 'cp' | 'mate'; value: number }

export type Evaluation = { score: Score; best?: string }

/** Evaluates the position after the given UCI moves, thinking for ms. */
export type Search = (moves: string[], ms: number) => Promise<Evaluation>

export type Blunder = {
  /** Index of the move in the game, from 0. */
  ply: number
  /** The owner's win chance (0-100) before and after the move. */
  before: number
  after: number
  drop: number
  /** The engine's preferred move, in UCI. */
  best?: string
}

export const SETTINGS = {
  /** A blunder loses at least this many points of win chance. */
  blunder: 20,
  /** Smaller drops from the quick pass also get a second look, because quick scores are noisy. */
  candidate: 10,
  quickMs: 500,
  deepMs: 2000,
  /** Quick pass limit, so very long games leave time for the second look. */
  quickBudgetMs: 75_000,
  /** Both passes together. The hard limit is 2 minutes. */
  totalBudgetMs: 110_000,
}

/** Win chance (0-100) for the side to move. Same curve Lichess publishes. */
export function winChance(s: Score): number {
  if (s.type === 'mate') return s.value > 0 ? 100 : 0
  return 100 / (1 + Math.exp(-0.00368208 * s.value))
}

/** Compares the position before a move (owner to move) with the one after it (opponent to move). */
export function judgeMove(ply: number, played: string, before: Evaluation, after: Evaluation): Blunder {
  const from = winChance(before.score)
  const to = 100 - winChance(after.score)
  // The engine's own first choice is never a mistake; any drop there is search noise.
  const drop = before.best === played ? 0 : Math.max(0, from - to)
  return { ply, before: from, after: to, drop, best: before.best }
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
  now: () => number = Date.now,
): Promise<Blunder[]> {
  const start = now()
  const own = moves.map((_, i) => i).filter((i) => i % 2 === (side === 'white' ? 0 : 1))

  const evaluate = async (stage: Progress['stage'], plies: number[], ms: number) => {
    const positions = [...new Set(plies.flatMap((p) => [p, p + 1]))]
    const found = new Map<number, Evaluation>()
    for (const n of positions) {
      onProgress({ stage, done: found.size, total: positions.length })
      found.set(n, await search(moves.slice(0, n), ms))
    }
    return plies.map((p) => judgeMove(p, moves[p], found.get(p)!, found.get(p + 1)!))
  }

  if (!own.length) return []
  const quickMs = Math.min(SETTINGS.quickMs, Math.floor(SETTINGS.quickBudgetMs / (own.length * 2)))
  const quick = await evaluate('quick', own, quickMs)

  const candidates = quick.filter((b) => b.drop >= SETTINGS.candidate).map((b) => b.ply)
  if (!candidates.length) return []
  const left = SETTINGS.totalBudgetMs - (now() - start)
  const deepMs = Math.min(SETTINGS.deepMs, Math.floor(left / (candidates.length * 2)))
  // Out of time (a very slow or paused device): keep the quick scores.
  const final = deepMs > quickMs ? await evaluate('deep', candidates, deepMs) : quick
  return final.filter((b) => b.drop >= SETTINGS.blunder)
}
