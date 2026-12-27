import { expect, it } from 'vitest'
import { SETTINGS } from '../domain/analysis'
import { sideOf } from '../domain/library'
import { playMove } from '../domain/moves'
import { parsePgn } from '../domain/pgn'
import { DEMO_PLAYER, demoGames } from './games'

it('ships finished, checked games whose blunders belong to the player', () => {
  const games = demoGames()
  expect(games.map((g) => g.analysis!.blunders.length)).toEqual([2, 6, 6])
  for (const { pgn, analysis, ...game } of games) {
    const parsed = parsePgn(pgn)
    if (!parsed.ok) throw new Error(parsed.error)
    expect(sideOf(game, DEMO_PLAYER)).toBe(analysis!.side)
    for (const { ply, drop, best, punishment } of analysis!.blunders) {
      expect(ply % 2).toBe(analysis!.side === 'white' ? 0 : 1)
      expect(drop).toBeGreaterThanOrEqual(SETTINGS.blunder)
      expect(playMove(parsed.game.moves[ply - 1].fen, best!)).toBeDefined()
      expect(playMove(parsed.game.moves[ply].fen, punishment[0])).toBeDefined()
    }
  }
})

it('identifies nobody', () => {
  for (const { pgn, white, black, url, playedAt } of demoGames()) {
    expect([white, black].sort()).toEqual([expect.stringMatching(/^Opponent \d$/), DEMO_PLAYER])
    expect([url, playedAt]).toEqual([undefined, undefined])
    expect([...pgn.matchAll(/^\[(\w+)/gm)].map((m) => m[1])).toEqual(['White', 'Black', 'Result', 'TimeControl', 'Termination'])
    expect(pgn).toMatch(/\[Termination "(You|Opponent \d) won by \w+"\]/)
  }
})
