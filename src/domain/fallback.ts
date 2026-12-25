import type { Blunder } from './analysis'
import { material } from './material'
import { formatLine, playMove, type Played } from './moves'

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

  const facts: string[] = []
  const check = moves[0].check, capture = isCapture(moves[0])
  if (moves[0].san.endsWith('#')) facts.push("Your opponent's reply is checkmate.")
  else if (check && capture) facts.push("Your opponent's reply is a check and a capture.")
  else if (check) facts.push("Your opponent's reply is a check.")
  else if (capture) facts.push("Your opponent's reply is a capture.")
  else facts.push("Your opponent's reply is a quiet move, with no check or capture.")

  if (settled) {
    const sign = blunder.ply % 2 ? -1 : 1
    const lost = sign * (material(before) - material(moves[settled - 1].fen))
    // A count, not "you lost": the difference can also come from the opponent promoting.
    if (lost > 0) facts.push(`After the punishment moves, the material count is ${lost} ${lost === 1 ? 'pawn' : 'pawns'} worse for you than before your move.`)
    else facts.push('After the punishment moves, the material count is no worse for you.')
  }
  return { moves, facts }
}

/** Text the owner can paste into an AI chat. It holds no names, only the position and engine moves. */
export function aiPrompt(before: string, played: Played, blunder: Blunder, reason?: string): string {
  const { ply } = blunder
  const percent = (n: number) => `${Math.round(n)}%`
  return [
    'Explain my chess mistake in simple words, for a beginner.',
    '',
    `Position before my move (FEN): ${before}`,
    `I played ${ply % 2 ? 'Black' : 'White'}: ${formatLine(before, ply, [played.uci])}`,
    `Stockfish prefers: ${formatLine(before, ply, blunder.bestLine.slice(0, 5)) || 'unknown'}`,
    `Stockfish's punishment of my move: ${formatLine(played.fen, ply + 1, blunder.punishment.slice(0, MAX_MOVES)) || 'unknown'}`,
    `My win chance fell from ${percent(blunder.before)} to ${percent(blunder.after)}.`,
    ...(reason ? [`My app says: ${reason}`] : []),
    '',
    'Say why my move was bad, why the better move works, and one thing to check next time.',
    'Rely on the Stockfish moves above. Check every move against the position, and say so if you are not sure.',
  ].join('\n')
}
