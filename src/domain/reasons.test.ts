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

describe('missing checkmate', () => {
  const before = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'
  it('names a mate in one, and a short forced mate', () => {
    expect(explainBlunder(before, 'h2h3', blunder({ missedMateIn: 1, bestLine: ['d1d8'] }))).toBe('You missed checkmate: 21. Rd8#.')
    expect(explainBlunder(before, 'h2h3', blunder({ missedMateIn: 2, bestLine: ['d1d7'] }))).toBe(
      'You missed a forced checkmate in 2 moves, starting with 21. Rd7.',
    )
  })
  it('stays silent about long mates', () => {
    expect(explainBlunder(before, 'h2h3', blunder({ missedMateIn: 7, bestLine: ['d1d7'] }))).toBeUndefined()
  })
})

describe('winning a pawn but losing a piece', () => {
  // Rxb7 takes a pawn while g5xh4 takes the knight; the owner then takes another pawn.
  const before = 'r5k1/1p6/2p5/6p1/7N/8/2R2PPP/1R4K1 w - - 0 1'
  it('names both', () => {
    expect(explainBlunder(before, 'b1b7', blunder({ punishment: ['g5h4', 'c2c6'] }))).toBe('This wins a pawn but loses your knight on h4: 21... gxh4.')
  })
  it('stays silent when the owner wins the piece back', () => {
    const back = 'r5k1/1p6/2n5/6p1/7N/8/2R2PPP/1R4K1 w - - 0 1'
    expect(explainBlunder(back, 'b1b7', blunder({ punishment: ['g5h4', 'c2c6'] }))).toBeUndefined()
  })
})

describe('losing a strong piece to a cheaper one', () => {
  const before = '6k1/5ppp/8/4n3/8/5Q2/P4PPP/6K1 w - - 0 1'
  it('names the trade', () => {
    expect(explainBlunder(before, 'a2a3', blunder({ punishment: ['e5f3', 'g2f3'] }))).toBe(
      'This lets a knight take your queen on f3: 21... Nxf3+.',
    )
  })
  it('stays silent when the owner took something equal first', () => {
    const equal = '6k1/5ppp/8/q3n3/8/5Q2/P2B1PPP/6K1 w - - 0 1'
    expect(explainBlunder(equal, 'd2a5', blunder({ punishment: ['e5f3', 'g2f3'] }))).toBeUndefined()
  })
})

describe('checkmate threats', () => {
  it('names a threat that a check did not stop', () => {
    const before = '8/pp5Q/3p4/k1p5/B2p4/1P1P1bq1/P1P3P1/R5K1 w - - 0 34'
    expect(explainBlunder(before, 'h7c7', blunder({ ply: 66, punishment: ['a5b4', 'a2a3', 'b4c3'] }))).toBe(
      "This does not stop your opponent's checkmate threat, Qxg2#.",
    )
  })
  it('names a new threat only when stopping it costs material', () => {
    const before = 'rn6/p1k1q2p/1pp3p1/5p2/2B2b2/2Q2P2/PP3P1P/R4RK1 w - - 0 24'
    const line = ['e7g5', 'g1h1', 'g5h4', 'e1e7', 'h4e7']
    expect(explainBlunder(before, 'a1e1', blunder({ ply: 46, punishment: line }))).toBe(
      'This lets your opponent threaten checkmate with Qxh2#, and stopping it costs you material.',
    )
    expect(explainBlunder(before, 'a1e1', blunder({ ply: 46, punishment: line.slice(0, 3) }))).toBeUndefined()
  })
})

describe('promotion', () => {
  const before = '8/8/P3P1k1/4p2p/6p1/4p3/5PPP/6K1 b - - 0 37'
  it('names the promoting move', () => {
    const line = ['f2e3', 'e6d5', 'a6a7', 'd5c4', 'a7a8q']
    expect(explainBlunder('8/8/P3P3/4pk1p/6p1/4p3/5PPP/6K1 b - - 0 37', 'f5e6', blunder({ ply: 73, punishment: line }))).toBe(
      'This lets your opponent promote a pawn: 40. a8=Q.',
    )
  })
  it('stays silent when the new queen can be taken', () => {
    const guarded = '7r/P7/6k1/8/8/8/8/6K1 b - - 0 37'
    expect(explainBlunder(guarded, 'g6g5', blunder({ ply: 73, punishment: ['a7a8q', 'h8a8'] }))).toBeUndefined()
    expect(explainBlunder(before, 'g6g5', blunder({ ply: 73, punishment: ['f2e3'] }))).toBeUndefined()
  })
})

it('gives no reason when nothing can be proved', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  expect(explainBlunder(start, 'a2a3', blunder({ ply: 0, punishment: ['e7e5', 'e2e4'], bestLine: ['e2e4', 'e7e5'] }))).toBeUndefined()
  expect(explainBlunder(start, 'a2a3', blunder({ ply: 0 }))).toBeUndefined()
})
