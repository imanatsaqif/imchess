import { describe, expect, it } from 'vitest'
import type { Blunder } from './analysis'
import { describePunishment, settleLine } from './fallback'
import { playMove } from './moves'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const blunder = (over: Partial<Blunder>): Blunder => ({ ply: 0, before: 60, after: 20, drop: 40, punishment: [], bestLine: [], ...over })
const describeLine = (before: string, played: string, over: Partial<Blunder>) =>
  describePunishment(before, playMove(before, played)!.fen, blunder(over))

describe('settleLine', () => {
  it('plays a best line until the captures are over', () => {
    const before = 'r4rk1/pN3pb1/5n2/3q2N1/1P2p3/P2nP3/1B1PK3/1R1Q2R1 b - - 4 23'
    const { moves } = settleLine(before, ['d3b2', 'b1b2', 'd5b7', 'b4b5', 'b7d5', 'd1f1', 'd5d3', 'e2e1'])
    expect(moves.map((m) => m.san)).toEqual(['Nxb2', 'Rxb2', 'Qxb7', 'b5', 'Qd5', 'Qf1', 'Qd3+'])
  })
  it('keeps a line of one move', () => {
    expect(settleLine(START, ['e2e4']).moves.map((m) => m.san)).toEqual(['e4'])
  })
})

describe('describePunishment', () => {
  it('counts lost material only once captures have settled', () => {
    const before = '2r3k1/5ppp/8/8/2B5/8/P4PPP/6K1 w - - 0 1'
    const { moves, facts } = describeLine(before, 'h2h3', { punishment: ['c8c4', 'a2a3', 'g7g6', 'g2g3'] })
    expect(moves.map((m) => m.san)).toEqual(['Rxc4', 'a3', 'g6'])
    expect(facts).toEqual(["Your opponent's best reply is 1... Rxc4, a capture.", 'A few moves later, the material count is 3 pawns worse for you.'])
  })
  it('makes no material claim in the middle of a trade or on a short line', () => {
    const before = '2r3k1/5ppp/8/8/2B5/1P6/P4PPP/6K1 w - - 0 1'
    expect(describeLine(before, 'h2h3', { punishment: ['c8c4', 'b3c4'] }).facts).toEqual(["Your opponent's best reply is 1... Rxc4, a capture."])
  })
  it('says when nothing is lost, and names a quiet reply', () => {
    const { facts } = describeLine(START, 'a2a3', { punishment: ['e7e5', 'e2e4', 'g8f6', 'b1c3'] })
    expect(facts).toEqual(["Your opponent's best reply is 1... e5."])
  })
  it('names checkmate', () => {
    const before = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2'
    expect(describeLine(before, 'g2g4', { ply: 2, punishment: ['d8h4'] }).facts).toEqual(["Your opponent's best reply is 2... Qh4#. That is checkmate."])
  })
  it('copes with no engine line', () => {
    expect(describeLine(START, 'a2a3', {})).toEqual({ moves: [], facts: [] })
  })
})
