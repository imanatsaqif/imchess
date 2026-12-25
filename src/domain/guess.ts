import { winChance, type Evaluation } from './analysis'

/** A guess passes if it loses less than this many points of win chance against the best move. */
export const GUESS_TOLERANCE = 5

export type Verdict = {
  passed: boolean
  /** The owner's win chance (0-100) after the best move and after the guess. */
  best: number
  guess: number
}

/** Both evaluations are taken after the move, so the opponent is to move. */
export function judgeGuess(afterBest: Evaluation, afterGuess: Evaluation): Verdict {
  const best = 100 - winChance(afterBest.score)
  const guess = 100 - winChance(afterGuess.score)
  return { passed: best - guess < GUESS_TOLERANCE, best, guess }
}
