import { Chess } from 'chess.js'

export type Move = {
  san: string
  /** Same move in engine notation, such as e7e8q. */
  uci: string
  from: string
  to: string
  /** Position after this move. */
  fen: string
  check: boolean
}

export type Game = {
  white: string
  black: string
  result: '1-0' | '0-1' | '1/2-1/2'
  date?: string
  termination?: string
  timeControl?: string
  startFen: string
  moves: Move[]
}

export type PgnError = 'empty' | 'multiple' | 'invalid' | 'unfinished' | 'no-moves' | 'unsupported'

export type PgnResult = { ok: true; game: Game } | { ok: false; error: PgnError }

const fail = (error: PgnError): PgnResult => ({ ok: false, error })

/** PGN uses "?" and "????.??.??" for unknown values. */
const known = (value?: string | null) => (value && !/^[?.\s]*$/.test(value) ? value : undefined)

/** Reads one finished standard game. Anything else is refused with a reason. */
export function parsePgn(text: string): PgnResult {
  const pgn = text.replace(/^\uFEFF/, '').trim()
  if (!pgn) return fail('empty')
  if ((pgn.match(/^\s*\[White\s+"/gm)?.length ?? 0) > 1) return fail('multiple')

  const chess = new Chess()
  try {
    chess.loadPgn(pgn)
  } catch {
    return fail('invalid')
  }

  const headers = chess.getHeaders()
  if (headers.FEN || (known(headers.Variant) && !/^standard$/i.test(headers.Variant))) return fail('unsupported')

  // chess.js reports "*" both for games in progress and when the result is missing.
  const result = headers.Result
  if (result !== '1-0' && result !== '0-1' && result !== '1/2-1/2') return fail('unfinished')

  const history = chess.history({ verbose: true })
  if (!history.length) return fail('no-moves')

  return {
    ok: true,
    game: {
      white: known(headers.White) ?? 'Unknown player',
      black: known(headers.Black) ?? 'Unknown player',
      result,
      date: known(headers.Date),
      termination: known(headers.Termination),
      timeControl: known(headers.TimeControl),
      startFen: history[0].before,
      moves: history.map((m) => ({ san: m.san, uci: m.lan, from: m.from, to: m.to, fen: m.after, check: /[+#]$/.test(m.san) })),
    },
  }
}
