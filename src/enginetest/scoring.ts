export type Score = { type: 'cp' | 'mate'; value: number }

/** Win chance (0-100) for the side to move. Same curve Lichess publishes. */
export function winChance(s: Score): number {
  if (s.type === 'mate') return s.value > 0 ? 100 : 0
  return 100 / (1 + Math.exp(-0.00368208 * s.value))
}

/** chances[i] is for the side to move before ply i, so it flips every ply. */
export function drops(chances: number[]): number[] {
  return chances.slice(0, -1).map((c, i) => c - (100 - chances[i + 1]))
}
