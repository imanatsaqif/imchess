import { afterEach, expect, it, vi } from 'vitest'
import type { SavedGame } from '../domain/library'
import { syncGames } from './chesscom'

const API = 'https://api.chess.com/pub/player/owner/games/'
const game = (n: number, over = {}) => ({
  url: `game/${n}`, rules: 'chess', end_time: n,
  pgn: `[White "Owner"]\n[Black "Rival${n}"]\n[Result "1-0"]\n\n1. e4 e5 1-0`, ...over,
})

/** Answers by URL, and fails the test if two requests ever overlap. */
function serve(pages: Record<string, unknown>) {
  const calls: string[] = []
  let busy = false
  vi.stubGlobal('fetch', async (url: string) => {
    expect(busy).toBe(false)
    busy = true
    await new Promise((r) => setTimeout(r, 2))
    busy = false
    calls.push(url.replace(API, ''))
    const page = pages[url.replace(API, '')]
    if (page instanceof Error) throw page
    return typeof page === 'number' ? new Response('', { status: page }) : Response.json(page)
  })
  return calls
}
const run = async (known: string[] = [], name = 'Owner') => {
  const saved: SavedGame[][] = []
  const problem = await syncGames(name, new Set(known), async (g) => { saved.push(g) }).then(() => undefined, (e) => e.problem)
  return { urls: saved.map((m) => m.map((g) => g.url)), problem }
}
afterEach(() => vi.unstubAllGlobals())

it('reads the two latest months, newest first, one request at a time', async () => {
  const calls = serve({ archives: { archives: [`${API}1`, `${API}2`, `${API}3`] }, 2: { games: [game(2)] }, 3: { games: [game(3), game(4)] } })
  expect(await run(['game/3'])).toEqual({ urls: [['game/4'], ['game/2']], problem: undefined })
  expect(calls).toEqual(['archives', '3', '2'])
})

it('skips variants, unfinished games and games of other players', async () => {
  serve({ archives: { archives: [`${API}1`] }, 1: { games: [
    game(1, { rules: 'chess960' }), game(2, { pgn: undefined }), game(3, { pgn: '[White "Owner"]\n[Result "*"]\n\n1. e4 *' }),
    game(4, { pgn: '[White "A"]\n[Black "B"]\n[Result "1-0"]\n\n1. e4 1-0' }), game(5),
  ] } })
  expect((await run()).urls).toEqual([['game/5']])
})

it('keeps the first month when the second fails', async () => {
  serve({ archives: { archives: [`${API}1`, `${API}2`] }, 1: 429, 2: { games: [game(2)] } })
  expect(await run()).toEqual({ urls: [['game/2']], problem: 'busy' })
})

it('names each problem', async () => {
  const calls = serve({})
  expect((await run([], '../x')).problem).toBe('bad-username')
  expect(calls).toEqual([])
  for (const [answer, problem] of [[404, 'unknown-user'], [500, 'failed'], [new TypeError('net'), 'offline'], [{}, 'failed'], [{ archives: ['https://evil.example/x'] }, 'failed']]) {
    serve({ archives: answer })
    expect((await run()).problem).toBe(problem)
  }
})
