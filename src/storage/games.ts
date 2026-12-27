import { mergeGame, type SavedAnalysis, type SavedGame } from '../domain/library'
import { database } from './db'

const run = database('imchess', 'games')

export function loadGames(): Promise<SavedGame[]> {
  return run('readonly', (store) => {
    const request = store.getAll()
    return () => request.result
  })
}

/** Stores games without duplicates. Returns them as stored, and how many were new. */
export async function addGames(games: SavedGame[]): Promise<{ stored: SavedGame[]; added: number }> {
  const result = await run('readwrite', (store) => {
    const stored: SavedGame[] = []
    let added = 0
    for (const game of games) {
      const request = store.get(game.id)
      request.onsuccess = () => {
        if (!request.result) added++
        const merged = mergeGame(request.result, game)
        stored.push(merged)
        store.put(merged)
      }
    }
    return () => ({ stored, added })
  })
  // Asks the browser not to clear the games when space runs low. It may refuse.
  navigator.storage?.persist?.().catch(() => {})
  return result
}

/** Stores the game too if it is missing, so a failed first save is made good. */
export function saveAnalysis(game: SavedGame, analysis: SavedAnalysis): Promise<void> {
  return run('readwrite', (store) => {
    const request = store.get(game.id)
    request.onsuccess = () => { store.put({ ...(request.result ?? game), analysis }) }
    return () => undefined
  })
}
