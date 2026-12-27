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
