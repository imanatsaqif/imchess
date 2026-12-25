import { sideOf, toSavedGame, type SavedGame } from '../domain/library'
import { parsePgn } from '../domain/pgn'

const API = 'https://api.chess.com/pub/player/'
// shortcut: only the 2 latest months with games, read further back if the owner stops syncing for longer
const MONTHS = 2

export type SyncProblem = 'bad-username' | 'unknown-user' | 'offline' | 'busy' | 'failed'

export class SyncError extends Error {
  constructor(readonly problem: SyncProblem) { super(problem) }
}

type ApiGame = { url?: string; pgn?: string; rules?: string; end_time?: number }

async function getJson(url: string): Promise<any> {
  let response: Response
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  } catch {
    throw new SyncError('offline')
  }
  if (response.status === 404) throw new SyncError('unknown-user')
  if (response.status === 429) throw new SyncError('busy')
  if (!response.ok) throw new SyncError('failed')
  return response.json().catch(() => { throw new SyncError('failed') })
}

/**
 * Reads the latest finished standard games, one request at a time, newest month first.
 * save runs after each month, so a later failure keeps what already arrived.
 */
export async function syncGames(username: string, known: Set<string>, save: (games: SavedGame[]) => Promise<void>): Promise<void> {
  if (!/^[\w-]{2,30}$/.test(username)) throw new SyncError('bad-username')
  const { archives } = await getJson(`${API}${username.toLowerCase()}/games/archives`)
  if (!Array.isArray(archives)) throw new SyncError('failed')

  for (const url of archives.slice(-MONTHS).reverse()) {
    if (typeof url !== 'string' || !url.startsWith(API)) throw new SyncError('failed')
    const { games } = await getJson(url)
    if (!Array.isArray(games)) throw new SyncError('failed')

    const found: SavedGame[] = []
    for (const { url, pgn, rules, end_time } of games as ApiGame[]) {
      if (rules !== 'chess' || !pgn || !url || !end_time || known.has(url)) continue
      const parsed = parsePgn(pgn)
      if (parsed.ok && sideOf(parsed.game, username)) found.push(toSavedGame(pgn, parsed.game, { url, endTime: end_time }))
      // Reading a game is slow on a phone; this keeps the page responding.
      await new Promise((resolve) => setTimeout(resolve))
    }
    if (found.length) await save(found)
  }
}
