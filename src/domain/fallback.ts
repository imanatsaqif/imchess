import type { Blunder } from './analysis'
import { material } from './material'
import { moveLabel, playMove, type Played } from './moves'

const MIN_MOVES = 3
const MAX_MOVES = 7

const isCapture = (move: Played) => move.san.includes('x')
const isQuiet = (move: Played) => !isCapture(move) && !move.san.includes('=')

export type Punishment = {
  /** The opponent's reply and what follows, ready to step through. */
  moves: Played[]
  /** Plain facts about those moves. Always true, never a guess at the cause. */
  facts: string[]
}

/** What follows a blunder, cut where captures have settled so the material count is fair. */
export function describePunishment(before: string, after: string, blunder: Blunder): Punishment {
  const all: Played[] = []
  let fen = after
  for (const uci of blunder.punishment.slice(0, MAX_MOVES + 1)) {
    const move = playMove(fen, uci)
    if (!move) break
    all.push(move)
    fen = move.fen
  }
  if (!all.length) return { moves: [], facts: [] }

  let settled = 0
  for (let n = Math.min(MAX_MOVES, all.length - 1); n >= MIN_MOVES && !settled; n--) {
    if (isQuiet(all[n - 1]) && isQuiet(all[n])) settled = n
  }
  const moves = all.slice(0, settled || MIN_MOVES)

  const reply = `Your opponent's best reply is ${moveLabel(blunder.ply + 1, moves[0].san)}`
  const kind = [moves[0].check && 'a check', isCapture(moves[0]) && 'a capture'].filter(Boolean).join(' and ')
  const facts = [moves[0].san.endsWith('#') ? `${reply}. That is checkmate.` : `${reply}${kind && `, ${kind}`}.`]

  if (settled) {
    const sign = blunder.ply % 2 ? -1 : 1
    const lost = sign * (material(before) - material(moves[settled - 1].fen))
    // A count, not "you lost": the difference can also come from the opponent promoting.
    if (lost > 0) facts.push(`A few moves later, the material count is ${lost} ${lost === 1 ? 'pawn' : 'pawns'} worse for you.`)
  }
  return { moves, facts }
}
