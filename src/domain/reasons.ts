import { Chess, type PieceSymbol, type Square } from 'chess.js'
import type { Blunder } from './analysis'
import { moveLabel, playMove } from './moves'

const NAMES: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const isPiece = (type: PieceSymbol) => type !== 'p' && type !== 'k'

/** White's material minus Black's, in pawns. */
function material(fen: string): number {
  let sum = 0
  for (const c of fen.split(' ')[0]) {
    const value = VALUES[c.toLowerCase() as PieceSymbol]
    if (value) sum += c === c.toUpperCase() ? value : -value
  }
  return sum
}

/** Plays a whole line. Undefined if any move is missing or illegal. */
function playLine(fen: string, line: (string | undefined)[]): string | undefined {
  for (const uci of line) {
    const move = uci && playMove(fen, uci)
    if (!move) return undefined
    fen = move.fen
  }
  return fen
}

/** The piece a move takes, if nothing can legally take back on that square. Pawns do not count. */
function takesUnanswered(fen: string, uci: string): { type: PieceSymbol; square: string } | undefined {
  const chess = new Chess(fen)
  const square = uci.slice(2, 4) as Square
  const taken = chess.get(square)
  if (!taken || !isPiece(taken.type)) return undefined
  chess.move({ from: uci.slice(0, 2), to: square, promotion: uci[4] })
  return chess.moves({ verbose: true }).some((m) => m.to === square) ? undefined : { type: taken.type, square }
}

/**
 * One short reason for a blunder, or undefined when no rule can prove one. Never guess here:
 * every rule needs the engine's line and the board to agree.
 */
export function explainBlunder(before: string, played: string, blunder: Blunder): string | undefined {
  const { ply, mateIn, punishment, bestLine } = blunder
  const after = playMove(before, played)?.fen
  if (!after) return undefined
  const sign = ply % 2 ? -1 : 1
  /** Material the owner gains between two positions. */
  const gain = (from: string, to: string) => sign * (material(to) - material(from))
  const reply = punishment[0] ? playMove(after, punishment[0]) : undefined

  if (reply) {
    const answer = moveLabel(ply + 1, reply.san)

    // 1. Allows checkmate.
    if (reply.san.endsWith('#')) return `This allows checkmate: ${answer}.`
    if (mateIn && mateIn > 1) return `This lets your opponent force checkmate in ${mateIn} moves, starting with ${answer}.`

    // 2. Loses a piece for nothing, even after the owner's best answer.
    const lost = takesUnanswered(after, reply.uci)
    const settled = playLine(after, punishment.slice(0, 2))
    if (lost && punishment.length > 1 && settled && -gain(before, settled) >= VALUES[lost.type]) {
      return `This lets your opponent take your ${NAMES[lost.type]} on ${lost.square} for free: ${answer}.`
    }

    // 3. Allows a fork that wins one of the targets.
    const fork = forkTargets(reply.fen, reply.to)
    const forked = playLine(after, punishment.slice(0, 3))
    const capture = punishment[2]
    if (
      fork.length > 1 && forked && capture?.slice(0, 2) === reply.to &&
      fork.some((t) => t.square === capture.slice(2, 4)) && -gain(before, forked) >= 2
    ) {
      const names = fork.map((t) => `${NAMES[t.type]} on ${t.square}`)
      return `This allows a fork: ${answer} attacks your ${names.slice(0, -1).join(', ')} and ${names.at(-1)}.`
    }
  }

  // 4. Misses a free piece, still ahead after the opponent's best answer.
  const best = bestLine[0] ? playMove(before, bestLine[0]) : undefined
  const free = best && takesUnanswered(before, best.uci)
  const kept = playLine(before, bestLine.slice(0, 2))
  if (free && bestLine.length > 1 && kept && gain(before, kept) >= VALUES[free.type]) {
    return `You missed a free ${NAMES[free.type]} on ${free.square}: ${moveLabel(ply, best.san)}.`
  }
  return undefined
}

/** The king and pieces attacked from a square, if the attacker cannot simply be taken. */
function forkTargets(fen: string, from: string): { type: PieceSymbol; square: string }[] {
  const chess = new Chess(fen)
  if (chess.moves({ verbose: true }).some((m) => m.to === from)) return []
  const owner = chess.turn()
  return chess
    .board()
    .flat()
    .filter((p) => p !== null)
    .filter((p) => p.color === owner && p.type !== 'p' && chess.attackers(p.square, owner === 'w' ? 'b' : 'w').includes(from as Square))
    .sort((a, b) => (b.type === 'k' ? 99 : VALUES[b.type]) - (a.type === 'k' ? 99 : VALUES[a.type]))
    .map((p) => ({ type: p.type, square: p.square }))
}
