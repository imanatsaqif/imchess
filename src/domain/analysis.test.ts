import { describe, expect, it } from 'vitest'
import { findBlunders, judgeMove, SETTINGS, winChance, worst, type Blunder, type Evaluation, type Search } from './analysis'

const cp = (value: number, best?: string): Evaluation => ({ score: { type: 'cp', value }, best })
const mate = (value: number, best?: string): Evaluation => ({ score: { type: 'mate', value }, best })

describe('winChance', () => {
  it('is even at 0, symmetric, and grows with the score', () => {
    expect(winChance({ type: 'cp', value: 0 })).toBe(50)
    expect(winChance({ type: 'cp', value: 300 }) + winChance({ type: 'cp', value: -300 })).toBeCloseTo(100)
    expect(winChance({ type: 'cp', value: 100 })).toBeCloseTo(59.1, 1)
  })

  it('treats mate as certain, and mate 0 as already lost', () => {
    expect(winChance({ type: 'mate', value: 4 })).toBe(100)
    expect(winChance({ type: 'mate', value: -4 })).toBe(0)
    expect(winChance({ type: 'mate', value: 0 })).toBe(0)
  })
})

describe('judgeMove', () => {
  it('measures the drop from the mover side', () => {
    expect(judgeMove(4, 'a2a3', cp(0), mate(2))).toMatchObject({ ply: 4, before: 50, after: 0, drop: 50 })
  })

  it('counts losing a pawn much less when already far ahead', () => {
    const even = judgeMove(0, 'x', cp(0), cp(100)).drop
    const ahead = judgeMove(0, 'x', cp(1000), cp(-900)).drop
    expect(ahead).toBeLessThan(even / 5)
  })

  it('gives no drop for an improvement, a checkmating move, or the engine first choice', () => {
    expect(judgeMove(0, 'x', cp(0), cp(-200)).drop).toBe(0)
    expect(judgeMove(0, 'x', mate(1), mate(0)).drop).toBe(0)
    expect(judgeMove(0, 'e2e4', cp(300, 'e2e4'), cp(300)).drop).toBe(0)
  })
})

it('worst keeps the 3 largest, earliest first on a tie', () => {
  const b = (ply: number, drop: number): Blunder => ({ ply, drop, before: 0, after: 0 })
  expect(worst([b(0, 25), b(2, 50), b(4, 30), b(6, 50)]).map((x) => x.ply)).toEqual([2, 6, 4])
})

describe('findBlunders', () => {
  const moves = (n: number) => Array.from({ length: n }, (_, i) => `m${i}`)

  /** Fake engine. White-side scores by position, with a separate table for the second look. */
  function engine(quick: Record<number, number>, deep = quick) {
    let clock = 0
    const calls: { n: number; ms: number }[] = []
    const search: Search = async (m, ms) => {
      const first = !calls.some((c) => c.n === m.length)
      calls.push({ n: m.length, ms })
      clock += ms
      const white = (first ? quick : deep)[m.length] ?? 0
      return cp(m.length % 2 ? -white : white)
    }
    return { search, calls, now: () => clock }
  }

  it('finds only the chosen side, in game order', async () => {
    // White throws away 300 at ply 2, Black at ply 5.
    const scores = { 3: -300, 4: -300, 5: -300 }
    const w = engine(scores), b = engine(scores)
    expect((await findBlunders(moves(8), 'white', w.search, undefined, w.now)).map((x) => x.ply)).toEqual([2])
    expect((await findBlunders(moves(8), 'black', b.search, undefined, b.now)).map((x) => x.ply)).toEqual([5])
  })

  it('reports none for a steady game, without a second look', async () => {
    const e = engine({})
    expect(await findBlunders(moves(10), 'white', e.search, undefined, e.now)).toEqual([])
    expect(e.calls.every((c) => c.ms === SETTINGS.quickMs)).toBe(true)
  })

  it('drops a false alarm after the second look', async () => {
    const e = engine({ 3: -300 }, { 3: -20 })
    expect(await findBlunders(moves(3), 'white', e.search, undefined, e.now)).toEqual([])
    expect(e.calls.filter((c) => c.ms === SETTINGS.deepMs).map((c) => c.n)).toEqual([2, 3])
  })

  it('confirms a borderline drop that the quick pass scored under 20', async () => {
    const e = engine({ 3: -150 }, { 3: -300 })
    expect((await findBlunders(moves(3), 'white', e.search, undefined, e.now)).map((x) => x.ply)).toEqual([2])
  })

  it('returns all blunders, not only 3', async () => {
    const e = engine({ 1: -300, 5: -300, 9: -300, 13: -300, 17: -300 })
    expect(await findBlunders(moves(18), 'white', e.search, undefined, e.now)).toHaveLength(5)
  })

  it('stays within budget for a very long game full of mistakes', async () => {
    const scores = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [4 * i + 1, -300]))
    const e = engine(scores)
    await findBlunders(moves(400), 'white', e.search, undefined, e.now)
    expect(e.now()).toBeLessThanOrEqual(SETTINGS.totalBudgetMs)
  })

  it('handles a side that never moved', async () => {
    const e = engine({})
    expect(await findBlunders(moves(1), 'black', e.search, undefined, e.now)).toEqual([])
    expect(e.calls).toEqual([])
  })

  it('passes engine failures on instead of returning a partial answer', async () => {
    await expect(findBlunders(moves(4), 'white', async () => { throw new Error('boom') })).rejects.toThrow('boom')
  })
})
