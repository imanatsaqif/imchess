import { worst, type Blunder, type Color } from './analysis'
import type { Explanation } from './coach'
import { parsePgn, type Game } from './pgn'
import type { Schedule } from './review'

export type SavedAnalysis = {
  side: Color
  blunders: Blunder[]
  /** What the owner did with each blunder, by ply. */
  reviewed: Record<number, 'solved' | 'shown'>
  /** AI explanations, by ply. Missing in analyses saved before they existed. */
  explanations?: Record<number, Explanation>
  /** When each puzzle returns, by ply. Missing in analyses saved before puzzles existed. */
  puzzles?: Record<number, Schedule>
}

export type SavedGame = {
  id: string
  pgn: string
  white: string
  black: string
  result: Game['result']
  timeControl?: string
  /** Milliseconds. Missing when the PGN has no date. */
  playedAt?: number
  /** Set for games that came from Chess.com. */
  url?: string
  analysis?: SavedAnalysis
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** Noon UTC, so the day stays the same in nearly every time zone. */
function dateToTime(date?: string): number | undefined {
  const time = /^\d{4}\.\d\d\.\d\d$/.test(date ?? '') ? Date.parse(`${date!.replaceAll('.', '-')}T12:00Z`) : NaN
  return Number.isNaN(time) ? undefined : time
}

export function toSavedGame(pgn: string, game: Game, synced?: { url: string; endTime: number }): SavedGame {
  const { white, black, result, timeControl } = game
  return {
    // No date: pasted and synced copies of one game can carry different dates.
    // shortcut: two identical games between the same players count as one, add the date if that ever happens
    id: [white.toLowerCase(), black.toLowerCase(), result, ...game.moves.map((m) => m.uci)].join(' '),
    pgn, white, black, result, timeControl,
    playedAt: synced ? synced.endTime * 1000 : dateToTime(game.date),
    url: synced?.url,
  }
}

/** Adds a game that may be stored already. Never loses its analysis or its Chess.com details. */
export function mergeGame(stored: SavedGame | undefined, added: SavedGame): SavedGame {
  if (!stored) return added
  return added.url ? { ...added, analysis: stored.analysis } : stored
}

export function sideOf(game: Pick<SavedGame, 'white' | 'black'>, username: string): Color | undefined {
  if (sameName(game.white, username)) return 'white'
  return sameName(game.black, username) ? 'black' : undefined
}

/** Newest first, undated on top. Hides games synced for a different username, such as a mistyped one. */
export function listGames(games: SavedGame[], username: string): SavedGame[] {
  const time = (g: SavedGame) => g.playedAt ?? Number.MAX_SAFE_INTEGER
  return games.filter((g) => !g.url || sideOf(g, username)).sort((a, b) => time(b) - time(a))
}

/** Games whose side is known, so they can be checked without asking. */
export const checkable = (games: SavedGame[], username: string) => listGames(games, username).filter((g) => sideOf(g, username))

/** Not checked, or only for the opponent, before the username was known. Reviews of such a result are left alone. */
export const isUnchecked = (g: SavedGame, username: string) =>
  !g.analysis || (g.analysis.side !== sideOf(g, username) && !Object.keys(g.analysis.reviewed).length)

/** The newest game not checked yet, on this device or another. */
export const nextToCheck = (games: SavedGame[], username: string, skipped: Set<string>) =>
  checkable(games, username).find((g) => isUnchecked(g, username) && !skipped.has(g.id))

export type ReviewStatus = { kind: 'unchecked' | 'clean' | 'open' | 'reviewed'; text: string }

/** Where a game stands: "open" means it still has blunders to review. */
export function reviewStatus({ analysis }: Pick<SavedGame, 'analysis'>): ReviewStatus {
  if (!analysis) return { kind: 'unchecked', text: 'Not checked yet' }
  const total = analysis.blunders.length
  const seen = Object.keys(analysis.reviewed).length
  if (!total) return { kind: 'clean', text: 'No blunders' }
  if (seen >= total) return { kind: 'reviewed', text: 'All reviewed' }
  return { kind: 'open', text: `${total - seen} to review` }
}

export type PieceName = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king'
const PIECES: Record<string, PieceName> = { N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king', O: 'king' }

/** The piece a move name such as "Qxb7" is about. */
export const pieceOf = (san: string): PieceName => PIECES[san[0]] ?? 'pawn'

/** The piece moved in the game's worst blunder. */
export function guiltyPiece({ pgn, analysis }: Pick<SavedGame, 'pgn' | 'analysis'>): PieceName | undefined {
  const [blunder] = worst(analysis?.blunders ?? [], 1)
  const parsed = blunder && parsePgn(pgn)
  const move = parsed?.ok && parsed.game.moves[blunder.ply]
  return move ? pieceOf(move.san) : undefined
}
