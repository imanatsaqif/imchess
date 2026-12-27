import { mergeGame, type SavedAnalysis, type SavedGame } from '../domain/library'
import { mergeAnalysis, mergeCopies, sameData } from '../domain/sync'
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

/** Combines copies from another device with what is stored here. Returns whether anything changed. */
export function combineGames(copies: SavedGame[], username: string): Promise<boolean> {
  return run('readwrite', (store) => {
    let changed = false
    for (const copy of copies) {
      const request = store.get(copy.id)
      request.onsuccess = () => {
        const stored: SavedGame | undefined = request.result
        const combined = stored ? mergeCopies(stored, copy, username) : copy
        if (stored && sameData(stored, combined)) return
        changed = true
        store.put(combined)
      }
    }
    return () => changed
  })
}

/** Stores the game too if it is missing, so a failed first save is made good.
 * Combined with the stored result, because a sync may have added reviews since the game was opened. */
export function saveAnalysis(game: SavedGame, analysis: SavedAnalysis): Promise<void> {
  return run('readwrite', (store) => {
    const request = store.get(game.id)
    request.onsuccess = () => {
      const stored: SavedGame = request.result ?? game
      const old = stored.analysis
      store.put({ ...stored, analysis: old?.side === analysis.side ? mergeAnalysis(old, analysis) : analysis })
    }
    return () => undefined
  })
}
