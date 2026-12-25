import { expect, it } from 'vitest'
import { listGames, mergeGame, sideOf, timeLabel, toSavedGame, type SavedGame } from './library'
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

it('names time controls', () => {
  expect(['600', '180+2', '30', '90', '1/86400', '-', undefined].map(timeLabel)).toEqual(['10 min', '3 min + 2 s', '30 s', '1.5 min', 'Daily', undefined, undefined])
})
