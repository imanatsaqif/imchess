import { expect, it } from 'vitest'
import { guiltyPiece, listGames, nextToCheck, mergeGame, reviewStatus, sideOf, toSavedGame, type SavedGame } from './library'
import { parsePgn } from './pgn'

const pgn = (date: string, white = 'Owner', moves = '1. e4 e5 2. Nf3') =>
  `[White "${white}"]\n[Black "Rival"]\n[Date "${date}"]\n[TimeControl "600"]\n[Result "1-0"]\n\n${moves} 1-0`
const save = (text: string, synced?: { url: string; endTime: number }): SavedGame => {
  const r = parsePgn(text)
  if (!r.ok) throw new Error(r.error)
  return toSavedGame(text, r.game, synced)
}
const synced = { url: 'https://www.chess.com/game/live/1', endTime: 1_800_000_000 }

it('gives pasted and synced copies of one game the same id, even with other dates, clocks and capitals', () => {
  const pasted = save(pgn('2026.12.19'))
  expect(save(pgn('2026.12.20', 'owner', '1. e4 {[%clk 0:10:00]} 1... e5 2. Nf3'), synced).id).toBe(pasted.id)
  expect(save(pgn('2026.12.19', 'Owner', '1. e4 e5 2. Nc3')).id).not.toBe(pasted.id)
})

it('keeps the analysis and Chess.com details whichever copy comes last', () => {
  const analysis = { side: 'white' as const, blunders: [], reviewed: {} }
  const pasted = { ...save(pgn('2026.12.19')), analysis }
  const both = mergeGame(pasted, save(pgn('2026.12.20'), synced))
  expect(both).toMatchObject({ analysis, url: synced.url, playedAt: 1_800_000_000_000 })
  expect(mergeGame(both, save(pgn('2026.12.19')))).toEqual(both)
})

it('finds the owner side, ignoring capitals', () => {
  expect(sideOf({ white: 'Rival', black: 'OwNer' }, 'owner')).toBe('black')
  expect(sideOf({ white: 'Rival', black: 'Other' }, 'owner')).toBeUndefined()
})

it('lists newest first and hides games synced for another username', () => {
  const old = save(pgn('2026.12.01')), fresh = save(pgn('2026.12.19')), undated = save(pgn('????.??.??'))
  const other = { ...save(pgn('2026.12.20', 'Stranger')), url: 'x' }
  expect(undated.playedAt).toBeUndefined()
  expect(listGames([old, other, fresh, undated], 'owner')).toEqual([undated, fresh, old])
})

it('says where a game stands', () => {
  const status = (count: number, seen: number) => reviewStatus({
    analysis: {
      side: 'white',
      blunders: Array.from({ length: count }, (_, ply) => ({ ply, before: 90, after: 50, drop: 40, punishment: [], bestLine: [] })),
      reviewed: Object.fromEntries(Array.from({ length: seen }, (_, ply) => [ply, 'solved' as const])),
    },
  })
  expect(reviewStatus({})).toEqual({ kind: 'unchecked', text: 'Not checked yet' })
  expect(status(0, 0)).toEqual({ kind: 'clean', text: 'No blunders' })
  expect(status(1, 0)).toEqual({ kind: 'open', text: '1 to review' })
  expect(status(5, 3)).toEqual({ kind: 'open', text: '2 to review' })
  expect(status(2, 2)).toEqual({ kind: 'reviewed', text: 'All reviewed' })
})

it('picks the newest unchecked game whose side is known', () => {
  const old = save(pgn('2026.12.01'))
  const recent = save(pgn('2026.12.20', 'Owner', '1. d4 d5'))
  const others = save(pgn('2026.12.24', 'Someone', '1. c4 c5'))
  const checked = { ...save(pgn('2026.12.25', 'Owner', '1. e4 c5')), analysis: { side: 'white' as const, blunders: [], reviewed: {} } }
  const games = [old, checked, others, recent]
  expect(nextToCheck(games, 'owner', new Set())).toBe(recent)
  expect(nextToCheck(games, 'owner', new Set([recent.id]))).toBe(old)
  expect(nextToCheck([others, checked], 'owner', new Set())).toBeUndefined()
  expect(nextToCheck(games, '', new Set())).toBeUndefined()
  // Checked for the opponent, before the username was known.
  const opponent = { ...checked, analysis: { ...checked.analysis, side: 'black' as const } }
  expect(nextToCheck([opponent], 'owner', new Set())).toBe(opponent)
  expect(nextToCheck([{ ...opponent, analysis: { ...opponent.analysis, reviewed: { 1: 'shown' as const } } }], 'owner', new Set())).toBeUndefined()
})

it('names the piece moved in the worst blunder', () => {
  const blunder = (ply: number, drop: number) => ({ ply, before: 90, after: 90 - drop, drop, punishment: [], bestLine: [] })
  const piece = (...blunders: ReturnType<typeof blunder>[]) =>
    guiltyPiece({ pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 1-0', analysis: { side: 'white', blunders, reviewed: {} } })
  expect(piece(blunder(0, 20), blunder(2, 40))).toBe('knight')
  expect(piece(blunder(0, 50), blunder(2, 40))).toBe('pawn')
  expect(piece(blunder(6, 30))).toBe('king')
  expect(piece()).toBeUndefined()
})
