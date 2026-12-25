import { mergeGame, type SavedAnalysis, type SavedGame } from '../domain/library'

const STORE = 'games'
let opening: Promise<IDBDatabase> | undefined

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('imchess', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
    request.onsuccess = () => {
      const db = request.result
      // The browser can close it, for example when site data is cleared; the next call reopens it.
      db.onclose = () => { opening = undefined }
      // Lets a newer version of the app in another tab upgrade the database.
      db.onversionchange = () => { db.close(); opening = undefined }
      resolve(db)
    }
    request.onerror = () => reject(request.error)
  }).catch((e) => { opening = undefined; throw e })
  return opening
}

/** Resolves once the whole transaction is stored, not when a single request succeeds. */
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => () => T): Promise<T> {
  const tx = (await open()).transaction(STORE, mode)
  return new Promise((resolve, reject) => {
    tx.onabort = () => reject(tx.error)
    const result = work(tx.objectStore(STORE))
    tx.oncomplete = () => resolve(result())
  })
}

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
