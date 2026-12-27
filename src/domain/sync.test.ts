import { expect, it } from 'vitest'
import type { Blunder } from './analysis'
import type { SavedAnalysis, SavedGame } from './library'
import type { LogEntry } from './log'
import { recordPuzzle, recordReview } from './review'
import { mergeAnalysis, mergeCopies, readSyncFile, writeSyncFile } from './sync'

const b = (ply: number): Blunder => ({ ply, before: 90, after: 40, drop: 50 + ply, punishment: [], bestLine: [] })
const checked: SavedAnalysis = { side: 'white', blunders: [b(2), b(4), b(6), b(8)], reviewed: {} }
const game = (analysis?: SavedAnalysis, over: Partial<SavedGame> = {}): SavedGame => ({ id: 'x', pgn: 'moves', white: 'Owner', black: 'Rival', result: '1-0', ...(analysis && { analysis }), ...over })
const ai = (bad: string) => ({ bad, good: 'g', habit: 'h', model: 'm' })

it('keeps the reviews, puzzles and explanations of both devices', () => {
  const phone = { ...recordReview(checked, 4, true, false, 10), explanations: { 4: ai('phone') } }
  const pc = { ...recordReview(recordReview(checked, 4, false, false, 10), 8, false, false, 10), explanations: { 8: ai('pc') } }
  const both = mergeAnalysis(phone, pc)
  expect(both).toEqual(mergeAnalysis(pc, phone))
  expect(both).toEqual({
    ...checked, reviewed: { 4: 'solved', 8: 'shown' }, puzzles: { 4: { step: 0, due: 11 }, 8: { step: 0, due: 11 } }, explanations: { 4: ai('phone'), 8: ai('pc') },
  })
})

it('lets the latest practice of a puzzle win, also when it went wrong', () => {
  const start = { ...checked, reviewed: { 8: 'shown' as const }, puzzles: { 8: { step: 2, due: 10 } } }
  const right = recordPuzzle(start, 8, true, 10)
  const wrongLater = recordPuzzle(start, 8, false, 12)
  expect(right.puzzles![8].due).toBeGreaterThan(wrongLater.puzzles![8].due)
  expect(mergeAnalysis(right, wrongLater).puzzles).toEqual(wrongLater.puzzles)
  const wrongSameDay = recordPuzzle(start, 8, false, 10)
  expect(mergeAnalysis(wrongSameDay, right).puzzles).toEqual(wrongSameDay.puzzles)
  const learned = recordPuzzle({ ...start, puzzles: { 8: { step: 3, due: 10 } } }, 8, true, 10)
  expect(mergeAnalysis(learned, { ...start, puzzles: { 8: { step: 3, due: 10 } } }).puzzles![8].step).toBe(4)
})

it('ends the same on three devices, whatever happened and in whatever order they are combined', () => {
  let seed = 1
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  for (let run = 0; run < 2000; run++) {
    const devices = [checked, checked, checked]
    const reviews = new Set<string>()
    const last: Record<number, number> = {}
    for (let day = 1; day < 60; day++) {
      const i = random(3)
      const ply = [2, 4, 6, 8][random(4)]
      const a = devices[i]
      if (random(4) === 0) devices[i] = mergeAnalysis(a, devices[random(3)])
      else if (!a.reviewed[ply]) { devices[i] = recordReview(a, ply, !!random(2), false, day); reviews.add(String(ply)); if (devices[i].puzzles?.[ply]) last[ply] = day }
      else if (a.puzzles?.[ply] && a.puzzles[ply].step < 4 && a.puzzles[ply].due <= day) { devices[i] = recordPuzzle(a, ply, !!random(3), day); last[ply] = day }
    }
    const [a, b, c] = devices
    const all = mergeAnalysis(mergeAnalysis(a, b), c)
    expect(mergeAnalysis(c, mergeAnalysis(b, a))).toEqual(all)
    expect(mergeAnalysis(all, a)).toEqual(all)
    expect(Object.keys(all.reviewed).sort()).toEqual([...reviews].sort())
    // Each puzzle ends where its latest practice left it.
    for (const [ply, day] of Object.entries(last)) {
      const { step, due } = all.puzzles![+ply]
      expect(due - ([1, 3, 7, 21][step] ?? 0)).toBe(day)
    }
  }
})

it('combines a pasted copy with the one from Chess.com, and a checked one with an unchecked one', () => {
  const synced = game(undefined, { url: 'https://www.chess.com/game/1', pgn: 'moves and clocks' })
  const pasted = game(recordReview(checked, 4, true, false, 10))
  expect(mergeCopies(pasted, synced, '')).toEqual({ ...synced, analysis: pasted.analysis })
  expect(mergeCopies(synced, pasted, '')).toEqual({ ...synced, analysis: pasted.analysis })
})

it('keeps the owner\'s side when a game was checked for both sides', () => {
  const other: SavedAnalysis = { side: 'black', blunders: [b(3)], reviewed: { 3: 'shown' } }
  expect(mergeCopies(game(other), game(checked), 'owner').analysis).toEqual(checked)
  expect(mergeCopies(game(other), game(checked), '').analysis).toEqual(other)
})

it('writes the same text for the same data and reads it back', () => {
  const entry: LogEntry = { id: '1', gameId: 'x', at: 5, kind: 'guess', ply: 2, fen: 'é', uci: 'e2e4', chance: 50, passed: true, best: 60 }
  const one = game(checked), two = game(undefined, { id: 'y' })
  const text = writeSyncFile({ username: 'owner', games: [one, two], log: [entry] })
  const { analysis, ...rest } = one
  expect(writeSyncFile({ username: 'owner', games: [two, { analysis, ...rest, timeControl: undefined }], log: [entry] })).toBe(text)
  expect(readSyncFile(text)).toEqual({ username: 'owner', games: [one, two], log: [entry] })
  expect(readSyncFile(writeSyncFile({ username: '', games: [], log: [] }))).toEqual({ username: '', games: [], log: [] })
})

it('refuses a file it does not understand', () => {
  for (const text of ['', '{', '[]', 'null', '{"app":"other"}', '{"app":"imchess","version":1,"username":"","games":[{"id":1}],"log":[]}']) expect(readSyncFile(text)).toBe('unreadable')
  expect(readSyncFile('{"app":"imchess","version":2}')).toBe('newer')
})

it('refuses a damaged result, which would otherwise be stored for good', () => {
  const read = (over: object) => readSyncFile(JSON.stringify({ app: 'imchess', version: 1, username: '', log: [], games: [game({ ...checked, ...over })] }))
  expect(read({})).toHaveProperty('games')
  for (const over of [{ blunders: [null] }, { blunders: [{ ply: 2 }] }, { reviewed: { 2: 'x' } }, { reviewed: { a: 'shown' } }, { puzzles: { 2: { step: 0 } } }, { puzzles: [] }, { explanations: { 2: {} } }]) expect(read(over)).toBe('unreadable')
})

it('keeps the blunders when the other copy has none', () => {
  expect(mergeAnalysis(checked, { ...checked, blunders: [] })).toEqual(checked)
  expect(mergeAnalysis({ ...checked, blunders: [] }, checked)).toEqual(checked)
})
