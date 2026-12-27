import type { LogEntry, MoveMade } from '../domain/log'
import { database } from './db'

// Apart from the games, so adding the log never upgrades the database that holds them.
const run = database('imchess-log', 'moves')

export function logMove(gameId: string, move: MoveMade): Promise<void> {
  const entry: LogEntry = { ...move, id: crypto.randomUUID(), gameId, at: Date.now() }
  return run('readwrite', (store) => {
    store.add(entry)
    return () => undefined
  })
}

export function loadLog(): Promise<LogEntry[]> {
  return run('readonly', (store) => {
    const request = store.getAll()
    return () => request.result
  })
}

/** Adds entries from another device. Entries never change, so writing one twice is harmless. */
export function addEntries(entries: LogEntry[]): Promise<void> {
  return run('readwrite', (store) => {
    for (const entry of entries) store.put(entry)
    return () => undefined
  })
}
