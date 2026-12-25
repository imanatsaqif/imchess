/** chances[i] is for the side to move before ply i, so it flips every ply. */
export function drops(chances: number[]): number[] {
  return chances.slice(0, -1).map((c, i) => c - (100 - chances[i + 1]))
}
