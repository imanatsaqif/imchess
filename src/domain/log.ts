type Tried = {
  /** The blunder being practised: index of the move in the game, from 0. */
  ply: number
  /** The position the move was played in. */
  fen: string
  uci: string
  /** The owner's win chance (0-100) after the move. */
  chance: number
}

/** A try at finding a safer move. A wrong one is strong evidence of a weakness. */
export type GuessMade = Tried & {
  kind: 'guess'
  passed: boolean
  /** The owner's win chance (0-100) with the best move. */
  best: number
}

/** An idea tried out on the answer steps. Weak evidence: never count it as a mistake. */
export type TestMade = Tried & {
  kind: 'test'
  /** False when the owner moved for the opponent. */
  own: boolean
  /** The engine's answer, in UCI. Missing when the move ended the game. */
  reply?: string
}

export type MoveMade = GuessMade | TestMade

/** Moves played in the game itself are not here: they are in the saved game. */
export type LogEntry = MoveMade & {
  /** Random, so entries made on two devices never collide. */
  id: string
  gameId: string
  /** Milliseconds. */
  at: number
}
