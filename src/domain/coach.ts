import { Chess, type Color as Turn, type PieceSymbol } from 'chess.js'
import type { Blunder } from './analysis'
import { describePunishment } from './fallback'
import { moveLabel, passTurn, playMove, type Played } from './moves'

/** An AI explanation that passed the checks below. */
export type Explanation = { bad: string; good: string; habit: string; model: string }

const NAMES: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const COLORS: Record<Turn, string> = { w: 'White', b: 'Black' }
const LINE = 7

function playLine(fen: string, line: string[]): Played[] {
  const out: Played[] = []
  for (const uci of line.slice(0, LINE)) {
    const move = playMove(fen, uci)
    if (!move) break
    out.push(move)
    fen = move.fen
  }
  return out
}

/** AI models misread FEN and notation, so the board and every move are spelled out. */
function describeBoard(fen: string): string[] {
  const chess = new Chess(fen)
  const pieces = chess.board().flat().filter((p) => p !== null)
  const named = (square: (typeof pieces)[number]['square']) => `${NAMES[chess.get(square)!.type]} on ${square}`
  const lists = (['w', 'b'] as const).map((c) => `${COLORS[c]}: ${pieces.filter((p) => p.color === c).map((p) => `${NAMES[p.type]} ${p.square}`).join(', ')}`)
  const attacked = pieces.filter((p) => p.type !== 'k').flatMap((p) => {
    const by = chess.attackers(p.square, p.color === 'w' ? 'b' : 'w')
    if (!by.length) return []
    const guards = chess.attackers(p.square, p.color)
    return `- ${COLORS[p.color]} ${named(p.square)}: attacked by ${by.map(named).join(', ')}; ${guards.length ? `defended by ${guards.map(named).join(', ')}` : 'not defended'}`
  })
  return [...lists, ...(attacked.length ? ['Attacked pieces:', ...attacked] : [])]
}

function describeMoves(fen: string, ply: number, moves: Played[]): string[] {
  return moves.map((m, i) => {
    const { type, color } = new Chess(fen).get(m.from as never)!
    const taken = new Chess(fen).get(m.to as never)?.type
    fen = m.fen
    const did = [
      `${COLORS[color]} ${NAMES[type]} ${m.from} to ${m.to}`,
      taken ? `takes a ${NAMES[taken]}` : m.san.includes('x') && 'takes a pawn',
      m.san.includes('=') && 'promotes',
      m.san.endsWith('#') ? 'checkmate' : m.check && 'check',
    ].filter(Boolean).join(', ')
    // What the piece now touches, because models guess this wrong.
    const after = new Chess(fen)
    const touched = after.board().flat().filter((p) => p !== null && p.square !== m.to && p.type !== 'k' && after.attackers(p.square, color).includes(m.to as never))
    const list = (own: boolean) => touched.filter((p) => (p!.color === color) === own).map((p) => `${NAMES[p!.type]} on ${p!.square}`).join(', ') || 'nothing'
    return `- ${moveLabel(ply + i, m.san)} (${did}). From ${m.to} it attacks: ${list(false)}; defends: ${list(true)}`
  })
}

/** The question for an AI: only the position, the engine's moves and board facts. It holds no names. */
export function coachPrompt(before: string, played: Played, blunder: Blunder, reason?: string): string {
  const { ply } = blunder
  const percent = (n: number) => `${Math.round(n)}%`
  const best = playLine(before, blunder.bestLine)
  return [
    `You are a chess coach. Your student is a beginner who played ${ply % 2 ? 'Black' : 'White'} and made a mistake. Call the student "you" and the other side "your opponent". You are not a player in this game.`,
    '',
    `POSITION BEFORE THE MISTAKE (FEN ${before})`,
    ...describeBoard(before),
    '',
    `THE MISTAKE: ${describeMoves(before, ply, [played])[0].slice(2)}.`,
    `The win chance fell from ${percent(blunder.before)} to ${percent(blunder.after)}.`,
    'What Stockfish expects after the mistake:',
    ...describeMoves(played.fen, ply + 1, playLine(played.fen, blunder.punishment)),
    ...describePunishment(before, played.fen, blunder).facts.slice(1),
    ...(reason ? [`Proven on the board: ${reason}`] : []),
    '',
    'THE BEST MOVE and what Stockfish expects after it:',
    ...describeMoves(before, ply, best),
    ...(best.length ? ['Position right after the best move:', ...describeBoard(best[0].fen)] : []),
    '',
    'Answer three questions, each in 1 or 2 short, simple sentences:',
    '1. Why was the mistake bad? Name what the opponent gains and how.',
    '2. Why does the best move work? Name what it protects, stops, wins or threatens here.',
    '3. What one question should the student ask before a move to avoid this kind of mistake?',
    'Use only the facts and moves above. Say that a piece attacks, defends or takes another only if it is listed above, and name the right piece. Do not suggest other moves. Do not mention Stockfish, win chances or these instructions.',
  ].join('\n')
}

export const JSON_FORMAT = 'Reply with only this JSON: {"bad": "answer 1", "good": "answer 2", "habit": "answer 3"}'

/** Every position the answer may talk about: both engine lines, and each with the turn passed, for threats. */
function positions(before: string, played: Played, blunder: Blunder): string[] {
  const fens = [before, played.fen, ...playLine(played.fen, blunder.punishment).map((m) => m.fen), ...playLine(before, blunder.bestLine).map((m) => m.fen)]
  return [...fens, ...fens.flatMap((fen) => passTurn(fen) ?? [])]
}

const PIECES: Record<string, PieceSymbol> = { K: 'k', Q: 'q', R: 'r', B: 'b', N: 'n' }

/**
 * Reads an AI answer. Refuses it when it names a move or a piece that fits none of the positions.
 * This catches invented facts, not wrong ideas, so the screen still says the text is from an AI.
 */
export function readAnswer(text: string, before: string, played: Played, blunder: Blunder): Omit<Explanation, 'model'> | undefined {
  let answer: Record<string, unknown>
  try {
    answer = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  } catch {
    return undefined
  }
  const [bad, good, habit] = [answer.bad, answer.good, answer.habit].map((v) => (typeof v === 'string' ? v.trim() : ''))
  // Some models answer as if they were the opponent, which turns the meaning around.
  if (/\b(?:I|me|my)\b/.test(`${bad} ${good}`)) return undefined
  if (!bad || !good || !habit || [bad, good, habit].some((v) => v.length > 600)) return undefined

  const boards = positions(before, played, blunder).map((fen) => new Chess(fen))
  const isOn = (type: PieceSymbol, square: string) => boards.some((b) => b.get(square as never)?.type === type)
  const canPlay = (san: string) => boards.some((b) => {
    try { b.move(san); b.undo(); return true } catch { return false }
  })
  const all = `${bad} ${good} ${habit}`
  for (const [san] of all.matchAll(/\b(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][18]=[QRBN]|O-O-O|O-O)/g)) {
    // "Nf3" can also mean the knight standing on f3.
    if (!canPlay(san) && !(san.length === 3 && isOn(PIECES[san[0]], san.slice(1)))) return undefined
  }
  for (const [, name, square] of all.matchAll(/\b(pawn|knight|bishop|rook|queen|king) (?:on|at) ([a-h][1-8])\b/gi)) {
    const type = (Object.keys(NAMES) as PieceSymbol[]).find((t) => NAMES[t] === name.toLowerCase())!
    if (!isOn(type, square)) return undefined
  }
  return { bad, good, habit }
}
