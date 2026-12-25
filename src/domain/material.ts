import type { PieceSymbol } from 'chess.js'

export const VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

/** White's material minus Black's, in pawns. */
export function material(fen: string): number {
  let sum = 0
  for (const c of fen.split(' ')[0]) {
    const value = VALUES[c.toLowerCase() as PieceSymbol]
    if (value) sum += c === c.toUpperCase() ? value : -value
  }
  return sum
}
