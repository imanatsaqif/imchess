import { describe, expect, it } from 'vitest'
import type { Evaluation } from './analysis'
import { judgeGuess } from './guess'
import { formatLine, isPromotion, legalMoves, moveLabel, playMove } from './moves'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const PROMOTE = '3r4/2P3k1/8/8/8/8/8/4K2R w K - 0 1'
const cp = (value: number): Evaluation => ({ score: { type: 'cp', value } })
const mate = (value: number): Evaluation => ({ score: { type: 'mate', value } })

describe('judgeGuess (scores are for the opponent, who moves next)', () => {
  it('accepts a good move that is not the engine first choice', () => {
    expect(judgeGuess(cp(-50), cp(-10)).passed).toBe(true)
  })
  it('refuses a move that loses 5 points or more', () => {
    const v = judgeGuess(cp(0), cp(60))
    expect(v.passed).toBe(false)
    expect(v.best).toBe(50)
    expect(v.guess).toBeCloseTo(44.5, 1)
  })
  it('accepts a guess that scores better than the best move', () => {
    expect(judgeGuess(cp(0), cp(-80)).passed).toBe(true)
  })
  it('accepts checkmate and refuses allowing mate', () => {
    expect(judgeGuess(cp(-300), mate(0))).toMatchObject({ passed: true, guess: 100 })
    expect(judgeGuess(cp(0), mate(1))).toMatchObject({ passed: false, guess: 0 })
  })
})

describe('move helpers', () => {
  it('lists legal destinations once each', () => {
    const dests = legalMoves(START)
    expect(dests.size).toBe(10)
    expect(dests.get('g1')?.sort()).toEqual(['f3', 'h3'])
    expect(legalMoves(PROMOTE).get('c7')?.sort()).toEqual(['c8', 'd8'])
    expect(legalMoves(PROMOTE).get('e1')).toContain('g1')
  })
  it('knows when a promotion choice is needed', () => {
    expect(isPromotion(PROMOTE, 'c7', 'd8')).toBe(true)
    expect(isPromotion(START, 'e2', 'e4')).toBe(false)
  })
  it('plays normal moves, castling and promotion', () => {
    expect(playMove(START, 'e2e4')).toMatchObject({ san: 'e4', uci: 'e2e4', check: false })
    expect(playMove(PROMOTE, 'e1g1')).toMatchObject({ san: 'O-O', uci: 'e1g1', check: false })
    expect(playMove(PROMOTE, 'c7d8n')).toMatchObject({ san: 'cxd8=N', uci: 'c7d8n' })
  })
  it('returns nothing for an illegal move', () => {
    expect(playMove(START, 'e2e5')).toBeUndefined()
  })
  it('numbers moves and lines', () => {
    expect(moveLabel(66, 'Qc7+')).toBe('34. Qc7+')
    expect(formatLine(START, 0, ['e2e4', 'e7e5', 'g1f3'])).toBe('1. e4 e5 2. Nf3')
    const black = playMove(START, 'e2e4')!.fen
    expect(formatLine(black, 1, ['e7e5', 'g1f3'])).toBe('1... e5 2. Nf3')
    expect(formatLine(START, 0, ['e2e4', 'e2e4'])).toBe('1. e4')
  })
})
