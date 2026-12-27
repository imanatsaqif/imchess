import { beforeEach, expect, it, vi } from 'vitest'
import type { SavedGame } from '../domain/library'

const db = vi.hoisted(() => ({ games: [] as SavedGame[], full: false, run: (_: number): Promise<any[]> => Promise.resolve([]), calls: [] as number[] }))
vi.mock('../storage/games', () => ({
  loadGames: async () => db.games,
  saveAnalysis: async (game: SavedGame, analysis: any) => {
    if (db.full) throw new Error('full')
    db.games = db.games.map((g) => (g.id === game.id ? { ...g, analysis } : g))
  },
}))
vi.mock('./analyzeGame', () => ({
  analyzeGame: (game: { moves: unknown[] }) => {
    const n = game.moves.length
    db.calls.push(n)
    let cancel = () => {}
    const stopped = new Promise<never>((_, reject) => { cancel = () => reject(new Error('stopped')) })
    return { result: Promise.race([db.run(n), stopped]), cancel }
  },
}))
import { createAutoCheck } from './autoCheck'

const line = ['1. e4', 'e5', '2. Nf3', 'Nc6', '3. Bb5', 'a6', '4. Ba4', 'Nf6', '5. O-O', 'Be7', '6. Re1', 'b5']
/** A game with this many moves; more moves is newer. */
const game = (n: number, result = '1-0'): SavedGame => ({ id: String(n), pgn: `[White "Owner"]\n[Black "Rival"]\n[Result "${result}"]\n\n${line.slice(0, n).join(' ')} ${result}`, white: 'Owner', black: 'Rival', result: '1-0', playedAt: n })
const checked = () => db.games.filter((g) => g.analysis).map((g) => +g.id)
const tick = () => new Promise((resolve) => setTimeout(resolve, 5))
const create = (sync = () => {}) => createAutoCheck(() => 'owner', () => {}, sync)

beforeEach(() => {
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) })
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} })
  let queue: Promise<unknown> = Promise.resolve()
  vi.stubGlobal('navigator', { locks: { request: (_: string, work: () => Promise<void>) => (queue = queue.then(work)) } })
  Object.assign(db, { games: [game(1), game(2), game(3)], full: false, run: async () => [], calls: [] })
})

it('stays off until started, then checks newest first and syncs once', async () => {
  const sync = vi.fn()
  const auto = create(sync)
  auto.wake(); await tick()
  expect(db.calls).toEqual([])
  auto.start(); await tick()
  expect(db.calls).toEqual([3, 2, 1])
  expect(sync).toHaveBeenCalledTimes(1)
  db.games = [...db.games, game(4)]
  auto.wake(); await tick()
  expect(db.calls).toEqual([3, 2, 1, 4])
})

it('syncs after every 10 games', async () => {
  const sync = vi.fn()
  db.games = Array.from({ length: 12 }, (_, i) => game(i + 1))
  create(sync).start(); await tick()
  expect(checked()).toHaveLength(12)
  expect(sync).toHaveBeenCalledTimes(2)
})

it('keeps finished games when stopped, and starts the stopped game again', async () => {
  db.run = (n) => (n === 2 ? new Promise(() => {}) : Promise.resolve([]))
  const auto = create()
  auto.start(); await tick()
  auto.stop()
  db.run = async () => []
  auto.start(); await tick()
  expect(checked()).toEqual([1, 2, 3])
  expect(db.calls).toEqual([3, 2, 2, 1])
  expect(auto.failed.value).toBe(0)
})

it('tries a failing game twice, then goes on with the rest', async () => {
  db.run = async (n) => { if (n === 3) throw new Error('no'); return [] }
  const auto = create()
  auto.start(); await tick()
  expect(db.calls).toEqual([3, 3, 2, 1])
  expect([checked(), auto.failed.value, auto.problem.value]).toEqual([[1, 2], 1, undefined])
})

it('stops when the engine keeps failing or nothing can be saved', async () => {
  db.games = Array.from({ length: 6 }, (_, i) => game(i + 1))
  db.run = async () => { throw new Error('no') }
  const auto = create()
  auto.start(); await tick()
  expect([db.calls.length, auto.problem.value]).toEqual([6, 'engine'])
  Object.assign(db, { full: true, run: async () => [], calls: [] })
  auto.start(); await tick()
  expect([db.calls, auto.problem.value]).toEqual([[6], 'storage'])
})

it('never gives an unfinished game to the engine', async () => {
  db.games = [game(5, '*'), game(4, '*'), game(3, '*'), game(1)]
  const auto = create()
  auto.start(); await tick()
  expect(db.calls).toEqual([1])
  expect([auto.failed.value, auto.problem.value]).toEqual([3, undefined])
})
