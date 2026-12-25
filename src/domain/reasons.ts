import { Chess, type PieceSymbol, type Square } from 'chess.js'
import type { Blunder } from './analysis'
import { material, VALUES } from './material'
import { moveLabel, playMove } from './moves'

const NAMES: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const isPiece = (type: PieceSymbol) => type !== 'p' && type !== 'k'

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
  const { ply, mateIn, missedMateIn, punishment, bestLine } = blunder
  const after = playMove(before, played)?.fen
  if (!after) return undefined
  const sign = ply % 2 ? -1 : 1
  /** Material the owner gains between two positions. */
  const gain = (from: string, to: string) => sign * (material(to) - material(from))
  const reply = punishment[0] ? playMove(after, punishment[0]) : undefined
  const best = bestLine[0] ? playMove(before, bestLine[0]) : undefined
  const answer = reply ? moveLabel(ply + 1, reply.san) : ''

  // Allows checkmate.
  if (reply) {
    if (reply.san.endsWith('#')) return `This allows checkmate: ${answer}.`
    if (mateIn && mateIn > 1) return `This lets your opponent force checkmate in ${mateIn} moves, starting with ${answer}.`
  }

  // Misses checkmate. Longer ones are too hard to be a useful reason.
  if (best?.san.endsWith('#')) return `You missed checkmate: ${moveLabel(ply, best.san)}.`
  if (best && missedMateIn && missedMateIn <= 3) {
    return `You missed a forced checkmate in ${missedMateIn} moves, starting with ${moveLabel(ply, best.san)}.`
  }

  if (reply) {
    // Loses a piece for nothing, even after the owner's best answer.
    const lost = takesUnanswered(after, reply.uci)
    const settled = playLine(after, punishment.slice(0, 2))
    if (lost && punishment.length > 1 && settled && -gain(before, settled) >= VALUES[lost.type]) {
      return `This lets your opponent take your ${NAMES[lost.type]} on ${lost.square} for free: ${answer}.`
    }
    // Wins a pawn, but loses a piece that cannot be taken back.
    const grabbed = new Chess(before).get(played.slice(2, 4) as Square)?.type
    if (lost && grabbed === 'p' && punishment.length > 1 && settled && -gain(after, settled) >= VALUES[lost.type] - 1) {
      return `This wins a pawn but loses your ${NAMES[lost.type]} on ${lost.square}: ${answer}.`
    }

    // Loses a piece to a cheaper one, even after taking back.
    const traded = new Chess(after).get(reply.to as Square)
    const taker = new Chess(after).get(reply.from as Square)
    if (
      !lost && traded && taker && taker.type !== 'k' && VALUES[traded.type] - VALUES[taker.type] >= 2 && isPiece(traded.type) &&
      punishment.length > 1 && settled && -gain(before, settled) >= 2
    ) {
      return `This lets a ${NAMES[taker.type]} take your ${NAMES[traded.type]} on ${reply.to}: ${answer}.`
    }

    // Allows a fork that wins one of the targets.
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

    // Leaves an existing checkmate threat in place, usually by giving a check first.
    const ignored = mateThreats(before).find((san) => mateThreats(reply.fen).includes(san))
    if (ignored) return `This does not stop your opponent's checkmate threat, ${ignored}.`

    // Lets the opponent create a checkmate threat that costs material to stop.
    const built = playLine(after, punishment.slice(0, 3))
    const paid = playLine(after, punishment.slice(0, 5))
    const threat = built && mateThreats(built)[0]
    if (threat && paid && punishment.length > 4 && -gain(before, paid) >= 2) {
      return `This lets your opponent threaten checkmate with ${threat}, and stopping it costs you material.`
    }

    // Lets a pawn promote.
    const promotion = findPromotion(after, ply + 1, punishment.slice(0, 7))
    if (promotion) return `This lets your opponent promote a pawn: ${promotion}.`
  }

  // Misses a free piece, still ahead after the opponent's best answer.
  const free = best && takesUnanswered(before, best.uci)
  const kept = playLine(before, bestLine.slice(0, 2))
  if (free && bestLine.length > 1 && kept && gain(before, kept) >= VALUES[free.type]) {
    return `You missed a free ${NAMES[free.type]} on ${free.square}: ${moveLabel(ply, best.san)}.`
  }
  return undefined
}

/** Checkmates the side that just moved would have if it could move again. */
function mateThreats(fen: string): string[] {
  const chess = new Chess(fen)
  if (chess.inCheck() || chess.isGameOver()) return []
  const [board, turn, castling] = fen.split(' ')
  try {
    return new Chess(`${board} ${turn === 'w' ? 'b' : 'w'} ${castling} - 0 1`).moves().filter((san) => san.endsWith('#'))
  } catch {
    return []
  }
}

/** The opponent's first promotion in a line, if the new piece cannot be taken at once. */
function findPromotion(fen: string, ply: number, line: string[]): string | undefined {
  for (const [i, uci] of line.entries()) {
    const move = playMove(fen, uci)
    if (!move) return undefined
    fen = move.fen
    if (i % 2 === 0 && uci.length === 5) {
      const taken = new Chess(fen).moves({ verbose: true }).some((m) => m.to === move.to)
      return taken ? undefined : moveLabel(ply + i, move.san)
    }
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
