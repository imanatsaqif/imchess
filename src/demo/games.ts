import type { Blunder, Color } from '../domain/analysis'
import { toSavedGame, type SavedGame } from '../domain/library'
import { parsePgn } from '../domain/pgn'
import data from './games.json'

/** The owner's name in the demo games. Real names, ratings, dates and links are not in the file. */
export const DEMO_PLAYER = 'You'

/** Real games, checked beforehand with the app's own SETTINGS. Changing those means checking these again. */
export function demoGames(): SavedGame[] {
  return data.map(({ pgn, side, blunders }) => {
    const parsed = parsePgn(pgn)
    if (!parsed.ok) throw new Error(parsed.error)
    return { ...toSavedGame(pgn, parsed.game), analysis: { side: side as Color, blunders: blunders as Blunder[], reviewed: {} } }
  })
}
