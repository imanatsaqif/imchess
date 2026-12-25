import { Chess } from 'chess.js'

export type Played = { san: string; uci: string; from: string; to: string; fen: string; check: boolean }

/** Legal destinations for each piece, in the shape the board needs. */
export function legalMoves(fen: string): Map<string, string[]> {
  const dests = new Map<string, string[]>()
  for (const m of new Chess(fen).moves({ verbose: true })) {
    const list = dests.get(m.from) ?? []
    if (!list.includes(m.to)) list.push(m.to)
    dests.set(m.from, list)
  }
  return dests
}

export const isPromotion = (fen: string, from: string, to: string) =>
  new Chess(fen).moves({ verbose: true }).some((m) => m.from === from && m.to === to && !!m.promotion)

/** Plays one UCI move, or returns undefined if it is not legal. */
export function playMove(fen: string, uci: string): Played | undefined {
  try {
    const m = new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    return { san: m.san, uci: m.lan, from: m.from, to: m.to, fen: m.after, check: /[+#]$/.test(m.san) }
  } catch {
    return undefined
  }
}

/** "34. Qc7+" or "34... b6". Ply counts from 0. */
export const moveLabel = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '...' : '.'} ${san}`

/** Writes an engine line with move numbers, such as "34... b6 35. Qxb6+". Stops at an illegal move. */
export function formatLine(fen: string, ply: number, line: string[]): string {
  const out: string[] = []
  for (const uci of line) {
    const move = playMove(fen, uci)
    if (!move) break
    out.push(out.length && ply % 2 ? move.san : moveLabel(ply, move.san))
    fen = move.fen
    ply++
  }
  return out.join(' ')
}

/** The same position with the other side to move, or undefined when passing is impossible. */
export function passTurn(fen: string): string | undefined {
  const chess = new Chess(fen)
  if (chess.inCheck() || chess.isGameOver()) return undefined
  const [board, turn, castling] = fen.split(' ')
  try {
    return new Chess(`${board} ${turn === 'w' ? 'b' : 'w'} ${castling} - 0 1`).fen()
  } catch {
    return undefined
  }
}
