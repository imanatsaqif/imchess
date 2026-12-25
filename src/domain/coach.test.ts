import { expect, it } from 'vitest'
import type { Blunder } from './analysis'
import { coachPrompt, readAnswer } from './coach'
import { playMove } from './moves'

// Black's knight on e5 can take the queen on f3; 21. Qe2 would have moved it to safety.
const before = '6k1/5ppp/8/4n3/8/5Q2/P4PPP/6K1 w - - 0 21'
const played = playMove(before, 'a2a3')!
const blunder: Blunder = { ply: 40, before: 90, after: 5, drop: 85, best: 'f3e2', bestLine: ['f3e2', 'e5g6'], punishment: ['e5f3', 'g2f3'] }
const read = (over: Record<string, unknown>, wrap = (s: string) => s) =>
  readAnswer(wrap(JSON.stringify({ bad: 'A knight takes your queen: Nxf3+.', good: 'Qe2 moves the queen away.', habit: 'What can they take?', ...over })), before, played, blunder)

it('spells out the board, the attacks and both lines, without names', () => {
  const text = coachPrompt(before, played, blunder, 'A reason.')
  expect(text).toContain('- White queen on f3: attacked by knight on e5; defended by pawn on g2')
  expect(text).toContain('THE MISTAKE: 21. a3 (White pawn a2 to a3). From a3 it attacks: nothing; defends: nothing.\nThe win chance fell from 90% to 5%.')
  expect(text).toContain('- 21... Nxf3+ (Black knight e5 to f3, takes a queen, check). From f3 it attacks: pawn on h2; defends: nothing')
  expect(text).toContain('- 21. Qe2 (White queen f3 to e2). From e2 it attacks: knight on e5; defends: pawn on a2, pawn on f2')
  expect(text).toContain('Proven on the board: A reason.')
})

it('accepts an answer that fits the board, also inside a code block', () => {
  expect(read({})?.good).toBe('Qe2 moves the queen away.')
  expect(read({}, (s) => '```json\n' + s + '\n```')?.habit).toBe('What can they take?')
  expect(read({ bad: 'The knight on e5 attacks your queen on f3. After gxf3 you are still down.' })).toBeDefined()
})

it('accepts a threat that needs another turn', () => {
  expect(read({ good: 'It also threatens Qe8#.' })).toBeDefined()
})

it('refuses invented moves and pieces', () => {
  expect(read({ bad: 'Black plays Bxh2+ and wins.' })).toBeUndefined()
  expect(read({ bad: 'Your bishop on c4 is lost.' })).toBeUndefined()
  expect(read({ good: 'It prepares O-O-O.' })).toBeUndefined()
})

it('refuses an answer written as the opponent, but allows "I" in the question', () => {
  expect(read({ bad: 'This lets me take your queen.' })).toBeUndefined()
  expect(read({ habit: 'What can they take if I play this?' })).toBeDefined()
})

it('refuses missing, broken or endless answers', () => {
  expect(read({ habit: ' ' })).toBeUndefined()
  expect(read({ bad: 3 })).toBeUndefined()
  expect(read({ bad: 'a'.repeat(601) })).toBeUndefined()
  expect(readAnswer('Sorry, I cannot help.', before, played, blunder)).toBeUndefined()
})
