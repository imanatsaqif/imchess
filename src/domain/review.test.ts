import { expect, it } from 'vitest'
import type { Blunder } from './analysis'
import type { SavedAnalysis, SavedGame } from './library'
import { dayNumber, findPuzzles, isLearned, nextToReview, recordPuzzle, recordReview, reschedule, type Schedule } from './review'

const TODAY = 1000
const b = (ply: number, drop: number): Blunder => ({ ply, before: 90, after: 90 - drop, drop, punishment: [], bestLine: [] })
const analysis = (over: Partial<SavedAnalysis> = {}): SavedAnalysis => ({ side: 'white', blunders: [b(2, 30), b(4, 60), b(6, 25), b(8, 50)], reviewed: {}, ...over })
const game = (a?: SavedAnalysis, over: Partial<SavedGame> = {}): SavedGame => ({ id: 'x', pgn: '', white: 'Owner', black: 'Rival', result: '1-0', analysis: a, ...over })
const plies = (games: SavedGame[], today = TODAY) => findPuzzles(games, 'owner', today).due.map((p) => p.blunder.ply)

it('returns after 1, 3, 7 and 21 days, then is learned', () => {
  let s: Schedule = recordReview(analysis(), 4, true, 0).puzzles![4]
  const days = [s.due]
  while (!isLearned(s)) {
    s = reschedule(s, true, s.due)
    if (!isLearned(s)) days.push(s.due)
  }
  expect(days).toEqual([1, 4, 11, 32])
})

it('starts again at 1 day after a miss', () => {
  expect(reschedule({ step: 3, due: TODAY }, false, TODAY)).toEqual({ step: 0, due: TODAY + 1 })
})

it('makes puzzles of the 3 worst blunders only, once reviewed', () => {
  let a = analysis()
  expect(findPuzzles([game(a), game()], 'owner', TODAY)).toEqual({ due: [], next: undefined })
  for (const ply of [2, 4, 6, 8]) a = recordReview(a, ply, false, TODAY)
  expect(a.reviewed).toEqual({ 2: 'shown', 4: 'shown', 6: 'shown', 8: 'shown' })
  expect(findPuzzles([game(a)], 'owner', TODAY)).toEqual({ due: [], next: TODAY + 1 })
  expect(plies([game(a)], TODAY + 1)).toEqual([4, 8, 2])
})

it('keeps the schedule when the same blunder is reviewed again in its game', () => {
  const a = analysis({ reviewed: { 4: 'solved' }, puzzles: { 4: { step: 2, due: TODAY + 5 } } })
  expect(recordReview(a, 4, false, TODAY)).toEqual(a)
})

it('puts the longest overdue first and leaves out learned ones', () => {
  const a = analysis({ reviewed: { 2: 'solved', 4: 'solved', 8: 'solved' }, puzzles: { 2: { step: 1, due: TODAY - 2 }, 4: { step: 4, due: 0 }, 8: { step: 0, due: TODAY } } })
  expect(plies([game(a)])).toEqual([2, 8])
  expect(plies([game(recordPuzzle(a, 2, true, TODAY))])).toEqual([8])
})

it('includes blunders reviewed before puzzles existed, but never the opponent\'s', () => {
  const old = analysis({ reviewed: { 4: 'shown' } })
  expect(plies([game(old)])).toEqual([4])
  expect(plies([game({ ...old, side: 'black' })])).toEqual([])
  expect(plies([game({ ...old, side: 'black' }, { white: 'A', black: 'B' })])).toEqual([4])
})

it('changes day at local midnight', () => {
  expect(dayNumber(new Date(2026, 11, 26, 0, 1)) - dayNumber(new Date(2026, 11, 25, 23, 59))).toBe(1)
  expect(dayNumber(new Date(2026, 11, 26, 23, 59))).toBe(dayNumber(new Date(2026, 11, 26, 0, 1)))
})

it('goes to the next game with something to review, and around to the top', () => {
  const open = (id: string) => game(analysis(), { id })
  const done = game(analysis({ blunders: [b(2, 30)], reviewed: { 2: 'shown' } }), { id: 'done' })
  const rival = game(analysis({ side: 'black' }), { id: 'rival' })
  const games = [open('a'), open('b'), done, rival, game(undefined, { id: 'unchecked' })]
  const next = (id: string, list = games) => nextToReview(list, id, 'owner')?.id
  expect(next('a')).toBe('b')
  expect(next('b')).toBe('a')
  expect(next('done')).toBe('a')
  expect(next('gone')).toBe('a')
  expect(next('a', [open('a'), done])).toBeUndefined()
})
