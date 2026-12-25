import { describe, expect, it } from 'vitest'
import { parsePgn } from './pgn'

const tags = (result: string, extra = '') => `[White "Ann"]\n[Black "Bob"]\n[Result "${result}"]\n${extra}\n`
const read = (text: string) => {
  const r = parsePgn(text)
  if (!r.ok) throw new Error(`refused: ${r.error}`)
  return r.game
}

describe('parsePgn accepts finished games', () => {
  it('reads players, result and moves', () => {
    const game = read(tags('0-1', '[Date "2026.12.25"]\n') + '1. f3 e5 2. g4 Qh4# 0-1')
    expect(game).toMatchObject({ white: 'Ann', black: 'Bob', result: '0-1', date: '2026.12.25' })
    expect(game.moves.map((m) => m.san)).toEqual(['f3', 'e5', 'g4', 'Qh4#'])
    expect(game.moves[3]).toMatchObject({ from: 'd8', to: 'h4', check: true })
    expect(game.moves[0].check).toBe(false)
  })

  it('keeps the position after each move', () => {
    const game = read(tags('1-0') + '1. e4 e5 1-0')
    expect(game.startFen).toMatch(/^rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR w /)
    expect(game.moves[0].fen).toMatch(/^rnbqkbnr\/pppppppp\/8\/8\/4P3\/8\/PPPP1PPP\/RNBQKBNR b /)
  })

  it.each([
    ['clock comments', tags('1-0') + '1. e4 {[%clk 0:09:58]} 1... e5 {[%clk 0:09:57]} 1-0'],
    ['variations', tags('1-0') + '1. e4 $1 (1. d4 d5) 1... e5 1-0'],
    ['Windows line endings', (tags('1-0') + '1. e4 e5 1-0').replace(/\n/g, '\r\n')],
    ['a leading byte order mark', '\uFEFF' + tags('1-0') + '1. e4 e5 1-0'],
    ['moves and result without tags', '1. e4 e5 1-0'],
  ])('handles %s', (_, pgn) => {
    expect(read(pgn).moves.map((m) => m.san)).toEqual(['e4', 'e5'])
  })

  it('handles castling, en passant and promotion', () => {
    const game = read('1. e4 a6 2. e5 d5 3. exd6 Nc6 4. dxc7 Nf6 5. cxd8=Q+ Nxd8 6. Nf3 e6 7. Be2 Be7 8. O-O O-O 1/2-1/2')
    expect(game.moves[4].fen.split(' ')[0]).toBe('rnbqkbnr/1pp1pppp/p2P4/8/8/8/PPPP1PPP/RNBQKBNR')
    expect(game.moves[8]).toMatchObject({ san: 'cxd8=Q+', uci: 'c7d8q' })
    expect(game.moves[14]).toMatchObject({ from: 'e1', to: 'g1', uci: 'e1g1' })
  })

  it('does not show placeholder tag values', () => {
    const game = read('[White "?"]\n[Black "?"]\n[Date "????.??.??"]\n[Result "1-0"]\n\n1. e4 1-0')
    expect(game).toMatchObject({ white: 'Unknown player', black: 'Unknown player', date: undefined })
  })
})

describe('parsePgn refuses everything else', () => {
  it.each([
    ['empty', '  \n '],
    ['invalid', 'hello there'],
    ['invalid', '1. e4 e5 2. Ke3 1-0'],
    ['unfinished', tags('*') + '1. e4 e5 *'],
    ['unfinished', '1. e4 e5'],
    ['unfinished', tags('1-0') + '1. e4 e5 *'],
    ['no-moves', tags('1-0') + '1-0'],
    ['multiple', tags('1-0') + '1. e4 1-0\n\n' + tags('0-1') + '1. d4 0-1'],
    ['unsupported', tags('1-0', '[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n') + '1. e4 1-0'],
    ['unsupported', tags('1-0', '[Variant "Chess960"]\n') + '1. e4 1-0'],
  ])('%s: %j', (error, pgn) => {
    expect(parsePgn(pgn)).toEqual({ ok: false, error })
  })
})
