import { worst, type Blunder } from './analysis'
import { sideOf, type SavedAnalysis, type SavedGame } from './library'

/** Days until a puzzle returns, one step further after each first-try solution. */
export const INTERVALS = [1, 3, 7, 21]

/** step: position in INTERVALS; past the end means learned. due: a day number from dayNumber. */
export type Schedule = { step: number; due: number }

export type Puzzle = { saved: SavedGame; blunder: Blunder }

/** A game's blunders not reviewed yet, worst first. */
export const toReview = ({ blunders, reviewed }: SavedAnalysis) => worst(blunders, blunders.length).filter((b) => !reviewed[b.ply])

/** False for the opponent's blunders, checked before the username was known. */
const isOwn = (g: SavedGame, username: string) => (sideOf(g, username) ?? g.analysis?.side) === g.analysis?.side

/** Every blunder not reviewed yet, over all games, worst first. */
export const findNew = (games: SavedGame[], username: string): Puzzle[] =>
  games.flatMap((saved) => (saved.analysis && isOwn(saved, username) ? toReview(saved.analysis).map((blunder) => ({ saved, blunder })) : []))
    .sort((a, b) => b.blunder.drop - a.blunder.drop)

/** The next checked game in the list with something to review, starting again at the top after the last one. */
export function nextToReview(games: SavedGame[], id: string, username: string): SavedGame | undefined {
  const at = games.findIndex((g) => g.id === id)
  return [...games.slice(at + 1), ...games.slice(0, Math.max(at, 0))].find((g) =>
    g.analysis && isOwn(g, username) && toReview(g.analysis).length)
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

const LEARNED = (today: number): Schedule => ({ step: INTERVALS.length, due: today })

/** Notes a review. A blunder solved on the first try is learned at once; a missed one, now or earlier, becomes a puzzle. */
export function recordReview(analysis: SavedAnalysis, ply: number, solved: boolean, firstTry: boolean, today: number): SavedAnalysis {
  const { reviewed, puzzles } = analysis
  return {
    ...analysis,
    reviewed: solved || !reviewed[ply] ? { ...reviewed, [ply]: solved ? 'solved' : 'shown' } : reviewed,
    ...(!puzzles?.[ply] && { puzzles: { ...puzzles, [ply]: firstTry && !reviewed[ply] ? LEARNED(today) : FIRST(today) } }),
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
    if (!analysis || !isOwn(saved, username)) continue
    const old = worst(analysis.blunders)
    for (const blunder of analysis.blunders) {
      if (!analysis.reviewed[blunder.ply]) continue
      // Without a schedule it was reviewed by an older version, which made puzzles of the 3 worst only.
      const schedule = analysis.puzzles?.[blunder.ply] ?? (old.includes(blunder) ? { step: 0, due: today } : undefined)
      if (!schedule || isLearned(schedule)) continue
      if (schedule.due <= today) due.push({ saved, blunder, day: schedule.due })
      else next = Math.min(next ?? Infinity, schedule.due)
    }
  }
  due.sort((a, b) => a.day - b.day || b.blunder.drop - a.blunder.drop)
  return { due: due.map(({ saved, blunder }) => ({ saved, blunder })), next }
}

export const inDays = (days: number) => (days <= 1 ? 'tomorrow' : `in ${days} days`)
