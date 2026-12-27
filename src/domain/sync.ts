import type { LogEntry } from './log'
import { sideOf, type SavedAnalysis, type SavedGame } from './library'
import { INTERVALS, type Schedule } from './review'

/** What the phone and the PC share through one file. */
export type SyncData = { username: string; games: SavedGame[]; log: LogEntry[] }

const APP = 'imchess'
const VERSION = 1

/** A choice that does not depend on the order, so both devices end up with the same. */
const either = <T>(a: T, b: T): T => (JSON.stringify(a) <= JSON.stringify(b) ? a : b)

/** The day a puzzle was last practised follows from its step and the day it returns. */
const practisedOn = ({ step, due }: Schedule) => due - (INTERVALS[step] ?? 0)

/** The latest practice wins. On the same day the lower step wins, so the puzzle returns sooner. */
function mergeSchedule(a: Schedule, b: Schedule): Schedule {
  return (practisedOn(a) - practisedOn(b) || b.step - a.step) >= 0 ? a : b
}

function mergePlies<T>(a: Record<number, T> = {}, b: Record<number, T> = {}, pick: (a: T, b: T) => T): Record<number, T> {
  const out = { ...a }
  for (const ply of Object.keys(b).map(Number)) out[ply] = ply in a ? pick(a[ply], b[ply]) : b[ply]
  return out
}

/** Combines two results for the same side of a game. No review, puzzle or explanation of either is lost. */
export function mergeAnalysis(a: SavedAnalysis, b: SavedAnalysis): SavedAnalysis {
  return {
    ...a, ...b,
    // The same in practice, because the engine's settings are fixed. If not, the longer list loses nothing.
    blunders: a.blunders.length === b.blunders.length ? either(a.blunders, b.blunders) : a.blunders.length > b.blunders.length ? a.blunders : b.blunders,
    reviewed: mergePlies(a.reviewed, b.reviewed, (x, y) => (x === 'solved' ? x : y)),
    ...((a.puzzles || b.puzzles) && { puzzles: mergePlies(a.puzzles, b.puzzles, mergeSchedule) }),
    ...((a.explanations || b.explanations) && { explanations: mergePlies(a.explanations, b.explanations, either) }),
  }
}

/** Two results for different sides cannot be combined: the owner's side wins, else the one with more reviews.
 * shortcut: a game without the owner's name, checked again for the other side, can return to the first side. Needs a date if it ever matters. */
function pickSide(a: SavedAnalysis, b: SavedAnalysis, owner?: string): SavedAnalysis {
  if (owner) return a.side === owner ? a : b
  const reviews = (x: SavedAnalysis) => Object.keys(x.reviewed).length
  return reviews(a) === reviews(b) ? either(a, b) : reviews(a) > reviews(b) ? a : b
}

/** Combines two copies of one game. The order does not matter. */
export function mergeCopies(a: SavedGame, b: SavedGame, username: string): SavedGame {
  const { analysis: x, ...gameA } = a
  const { analysis: y, ...gameB } = b
  // A copy from Chess.com knows more than a pasted one.
  const game = !!a.url === !!b.url ? either(gameA, gameB) : a.url ? gameA : gameB
  const analysis = x && y ? (x.side === y.side ? mergeAnalysis(x, y) : pickSide(x, y, sideOf(game, username))) : x ?? y
  return analysis ? { ...game, analysis } : game
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1)

/** The same data always gives the same text. One item per line keeps GitHub's older versions small. */
export function writeSyncFile({ username, games, log }: SyncData): string {
  const lines = (items: { id: string }[]) => [...items].sort(byId).map((item) => JSON.stringify(sorted(item))).join(',\n')
  return `{"app":"${APP}","version":${VERSION},"username":${JSON.stringify(username)},"games":[\n${lines(games)}\n],"log":[\n${lines(log)}\n]}\n`
}

/** Sorts the names inside, because two devices can store the same data in a different order. */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, v]) => [name, sorted(v)]))
}

export const sameData = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b))

const isObject = (x: any) => !!x && typeof x === 'object' && !Array.isArray(x)
const isText = (x: any) => typeof x === 'string'
const isTexts = (x: any) => Array.isArray(x) && x.every(isText)
const isBlunder = (x: any) => isObject(x) && [x.ply, x.before, x.after, x.drop].every(Number.isFinite) && isTexts(x.punishment) && isTexts(x.bestLine)
/** Checks what is noted for each ply, if anything is. */
const eachPly = (x: any, check: (value: any) => boolean) => x === undefined || (isObject(x) && Object.entries(x).every(([ply, value]) => /^\d+$/.test(ply) && check(value)))
const isAnalysis = (x: any) => isObject(x) && ['white', 'black'].includes(x.side) && Array.isArray(x.blunders) && x.blunders.every(isBlunder)
  && isObject(x.reviewed) && eachPly(x.reviewed, (r) => r === 'solved' || r === 'shown')
  && eachPly(x.puzzles, (p) => isObject(p) && Number.isInteger(p.step) && p.step >= 0 && Number.isInteger(p.due))
  && eachPly(x.explanations, (e) => isObject(e) && [e.bad, e.good, e.habit, e.model].every(isText))
const isGame = (x: any) => isObject(x) && [x.id, x.pgn, x.white, x.black].every(isText) && (x.analysis === undefined || isAnalysis(x.analysis))
const isEntry = (x: any) => isObject(x) && typeof x.id === 'string' && typeof x.gameId === 'string'

/** "newer" means a later version of the app wrote it. Neither problem may lead to replacing the file. */
export function readSyncFile(text: string): SyncData | 'newer' | 'unreadable' {
  let file: any
  try { file = JSON.parse(text) } catch { return 'unreadable' }
  if (file?.app !== APP) return 'unreadable'
  if (file.version > VERSION) return 'newer'
  const { username, games, log } = file
  if (typeof username !== 'string' || !Array.isArray(games) || !Array.isArray(log) || !games.every(isGame) || !log.every(isEntry)) return 'unreadable'
  return { username, games, log }
}
