import { describe, expect, it } from 'vitest'
import type { Blunder } from './analysis'
import { aiPrompt, describePunishment } from './fallback'
import { playMove } from './moves'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const blunder = (over: Partial<Blunder>): Blunder => ({ ply: 0, before: 60, after: 20, drop: 40, punishment: [], bestLine: [], ...over })
const describeLine = (before: string, played: string, over: Partial<Blunder>) =>
  describePunishment(before, playMove(before, played)!.fen, blunder(over))

describe('describePunishment', () => {
  it('counts lost material only once captures have settled', () => {
    const before = '2r3k1/5ppp/8/8/2B5/8/P4PPP/6K1 w - - 0 1'
    const { moves, facts } = describeLine(before, 'h2h3', { punishment: ['c8c4', 'a2a3', 'g7g6', 'g2g3'] })
    expect(moves.map((m) => m.san)).toEqual(['Rxc4', 'a3', 'g6'])
    expect(facts).toEqual(["Your opponent's reply is a capture.", 'After the punishment moves, the material count is 3 pawns worse for you than before your move.'])
  })
  it('makes no material claim in the middle of a trade or on a short line', () => {
    const before = '2r3k1/5ppp/8/8/2B5/1P6/P4PPP/6K1 w - - 0 1'
    expect(describeLine(before, 'h2h3', { punishment: ['c8c4', 'b3c4'] }).facts).toEqual(["Your opponent's reply is a capture."])
  })
  it('says when nothing is lost, and names a quiet reply', () => {
    const { facts } = describeLine(START, 'a2a3', { punishment: ['e7e5', 'e2e4', 'g8f6', 'b1c3'] })
    expect(facts).toEqual(["Your opponent's reply is a quiet move, with no check or capture.", 'After the punishment moves, the material count is no worse for you.'])
  })
  it('names checkmate', () => {
    const before = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2'
    expect(describeLine(before, 'g2g4', { ply: 2, punishment: ['d8h4'] }).facts).toEqual(["Your opponent's reply is checkmate."])
  })
  it('copes with no engine line', () => {
    expect(describeLine(START, 'a2a3', {})).toEqual({ moves: [], facts: [] })
  })
})

it('aiPrompt gives the position, the engine moves and a warning', () => {
  const text = aiPrompt(START, playMove(START, 'a2a3')!, blunder({ bestLine: ['e2e4', 'e7e5'], punishment: ['e7e5'] }), 'A reason.')
  expect(text).toContain(START)
  expect(text).toContain('I played White: 1. a3')
  expect(text).toContain('Stockfish prefers: 1. e4 e5')
  expect(text).toContain("punishment of my move: 1... e5")
  expect(text).toContain('from 60% to 20%')
  expect(text).toContain('My app says: A reason.')
  expect(text).toContain('say so if you are not sure')
})
