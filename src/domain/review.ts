import { worst, type Blunder } from './analysis'
import { sideOf, type SavedAnalysis, type SavedGame } from './library'

/** Days until a puzzle returns, one step further after each first-try solution. */
export const INTERVALS = [1, 3, 7, 21]

/** step: position in INTERVALS; past the end means learned. due: a day number from dayNumber. */
export type Schedule = { step: number; due: number }

export type Puzzle = { saved: SavedGame; blunder: Blunder }

/** A game's blunders not reviewed yet, worst first. */
export const toReview = ({ blunders, reviewed }: SavedAnalysis) => worst(blunders, blunders.length).filter((b) => !reviewed[b.ply])

/** The next checked game in the list with something to review, starting again at the top after the last one. */
export function nextToReview(games: SavedGame[], id: string, username: string): SavedGame | undefined {
  const at = games.findIndex((g) => g.id === id)
  return [...games.slice(at + 1), ...games.slice(0, Math.max(at, 0))].find((g) =>
    g.analysis && (sideOf(g, username) ?? g.analysis.side) === g.analysis.side && toReview(g.analysis).length)
}

/** Counts calendar days on the owner's clock, so a puzzle is due from midnight, not after 24 hours. */
export const dayNumber = (now: Date) => Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000)

const FIRST = (today: number): Schedule => ({ step: 0, due: today + INTERVALS[0] })

/** A solution on the first try moves on; anything else starts again. */
export function reschedule(schedule: Schedule | undefined, firstTry: boolean, today: number): Schedule {
  if (!firstTry) return FIRST(today)
  const step = (schedule?.step ?? 0) + 1
  return { step, due: today + (INTERVALS[step] ?? 0) }
}

export const isLearned = (schedule: Schedule) => schedule.step >= INTERVALS.length

/** Notes a review. The 3 worst blunders of a game become puzzles the first time. */
export function recordReview(analysis: SavedAnalysis, ply: number, solved: boolean, today: number): SavedAnalysis {
  const { reviewed, puzzles, blunders } = analysis
  const isPuzzle = !puzzles?.[ply] && worst(blunders).some((b) => b.ply === ply)
  return {
    ...analysis,
    reviewed: solved || !reviewed[ply] ? { ...reviewed, [ply]: solved ? 'solved' : 'shown' } : reviewed,
    ...(isPuzzle && { puzzles: { ...puzzles, [ply]: FIRST(today) } }),
  }
}

export function recordPuzzle(analysis: SavedAnalysis, ply: number, firstTry: boolean, today: number): SavedAnalysis {
  return { ...analysis, puzzles: { ...analysis.puzzles, [ply]: reschedule(analysis.puzzles?.[ply], firstTry, today) } }
}

/** Puzzles to do today, longest overdue first, and the day the next one comes if there are none. */
export function findPuzzles(games: SavedGame[], username: string, today: number): { due: Puzzle[]; next?: number } {
  const due: (Puzzle & { day: number })[] = []
  let next: number | undefined
  for (const saved of games) {
    const { analysis } = saved
    // Skips the opponent's blunders, checked before the username was known.
    if (!analysis || (sideOf(saved, username) ?? analysis.side) !== analysis.side) continue
    for (const blunder of worst(analysis.blunders)) {
      if (!analysis.reviewed[blunder.ply]) continue
      // Reviewed before puzzles existed: due now.
      const schedule = analysis.puzzles?.[blunder.ply] ?? { step: 0, due: today }
      if (isLearned(schedule)) continue
      if (schedule.due <= today) due.push({ saved, blunder, day: schedule.due })
      else next = Math.min(next ?? Infinity, schedule.due)
    }
  }
  due.sort((a, b) => a.day - b.day || b.blunder.drop - a.blunder.drop)
  return { due: due.map(({ saved, blunder }) => ({ saved, blunder })), next }
}

export const inDays = (days: number) => (days <= 1 ? 'tomorrow' : `in ${days} days`)
