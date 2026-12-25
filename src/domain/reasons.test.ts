import { describe, expect, it } from 'vitest'
import type { Blunder } from './analysis'
import { explainBlunder } from './reasons'

const blunder = (over: Partial<Blunder>): Blunder => ({ ply: 40, before: 50, after: 10, drop: 40, punishment: [], bestLine: [], ...over })

describe('checkmate', () => {
  const before = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2'
  it('names a mate on the next move', () => {
    expect(explainBlunder(before, 'g2g4', blunder({ ply: 2, mateIn: 1, punishment: ['d8h4'] }))).toBe('This allows checkmate: 2... Qh4#.')
  })
  it('counts a longer forced mate', () => {
    const b = blunder({ ply: 2, mateIn: 3, punishment: ['b8c6', 'a2a3', 'f8c5'] })
    expect(explainBlunder(before, 'g2g4', b)).toBe('This lets your opponent force checkmate in 3 moves, starting with 2... Nc6.')
  })
})

describe('losing a piece for free', () => {
  // White plays a3 or h3; the bishop on c4 is attacked by the rook on c8.
  const loose = '2r3k1/5ppp/8/8/2B5/8/P4PPP/6K1 w - - 0 1'
  const guarded = '2r3k1/5ppp/8/8/2B5/1P6/P4PPP/6K1 w - - 0 1'
  it('names the piece and its square', () => {
    expect(explainBlunder(loose, 'h2h3', blunder({ punishment: ['c8c4', 'a2a3'] }))).toBe(
      'This lets your opponent take your bishop on c4 for free: 21... Rxc4.',
    )
  })
  it('stays silent when the owner can take back', () => {
    expect(explainBlunder(guarded, 'h2h3', blunder({ punishment: ['c8c4', 'b3c4'] }))).toBeUndefined()
  })
  it('stays silent when the owner wins material back elsewhere', () => {
    const swap = '2r3k1/5ppp/8/3n4/2B5/8/P4PPP/3R2K1 w - - 0 1'
    expect(explainBlunder(swap, 'h2h3', blunder({ punishment: ['c8c4', 'd1d5'] }))).toBeUndefined()
  })
  it('stays silent when it is only a pawn, or when the line is too short to prove it', () => {
    const pawn = '2r3k1/5ppp/8/8/2P5/8/P4PPP/6K1 w - - 0 1'
    expect(explainBlunder(pawn, 'h2h3', blunder({ punishment: ['c8c4', 'a2a3'] }))).toBeUndefined()
    expect(explainBlunder(loose, 'h2h3', blunder({ punishment: ['c8c4'] }))).toBeUndefined()
  })
  it('works for Black', () => {
    const black = '6k1/5ppp/8/2b5/8/8/5PPP/2R3K1 b - - 0 1'
    expect(explainBlunder(black, 'h7h6', blunder({ ply: 41, punishment: ['c1c5', 'g7g6'] }))).toBe(
      'This lets your opponent take your bishop on c5 for free: 22. Rxc5.',
    )
  })
})

describe('fork', () => {
  // A knight on d4 goes to c2, hitting the king on e1 and the rook on a1.
  const before = '6k1/5ppp/8/8/3n4/8/5PPP/R3K3 w - - 0 1'
  it('names the targets', () => {
    expect(explainBlunder(before, 'h2h3', blunder({ punishment: ['d4c2', 'e1d2', 'c2a1'] }))).toBe(
      'This allows a fork: 21... Nc2+ attacks your king on e1 and rook on a1.',
    )
  })
  it('stays silent when the engine line does not win a target', () => {
    expect(explainBlunder(before, 'h2h3', blunder({ punishment: ['d4c2', 'e1d2', 'c2b4'] }))).toBeUndefined()
  })
  it('stays silent when the forking piece can be taken', () => {
    const guarded = '6k1/5ppp/8/8/3n4/3B4/5PPP/R3K3 w - - 0 1'
    expect(explainBlunder(guarded, 'h2h3', blunder({ punishment: ['d4c2', 'e1d2', 'c2a1'] }))).toBeUndefined()
  })
})

describe('missing a free piece', () => {
  const before = '6k1/5ppp/8/3n4/8/8/5PPP/3R2K1 w - - 0 1'
  it('names it', () => {
    expect(explainBlunder(before, 'h2h3', blunder({ bestLine: ['d1d5', 'g7g6'] }))).toBe('You missed a free knight on d5: 21. Rxd5.')
  })
  it('stays silent when it is defended', () => {
    const guarded = '6k1/5ppp/4p3/3n4/8/8/5PPP/3R2K1 w - - 0 1'
    expect(explainBlunder(guarded, 'h2h3', blunder({ bestLine: ['d1d5', 'e6d5'] }))).toBeUndefined()
  })
})

it('gives no reason when nothing can be proved', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  expect(explainBlunder(start, 'a2a3', blunder({ ply: 0, punishment: ['e7e5', 'e2e4'], bestLine: ['e2e4', 'e7e5'] }))).toBeUndefined()
  expect(explainBlunder(start, 'a2a3', blunder({ ply: 0 }))).toBeUndefined()
})
