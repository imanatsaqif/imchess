import { beforeEach, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ run: async (_: (games: any[]) => Promise<void>) => {}, calls: [] as string[] }))
vi.mock('../storage/games', () => ({ addGames: async (games: any[]) => ({ added: games.length }) }))
vi.mock('./chesscom', async (original) => ({
  ...(await original<typeof import('./chesscom')>()),
  syncGames: (name: string, _: Set<string>, save: (games: any[]) => Promise<void>) => { api.calls.push(name); return api.run(save) },
}))
import { SyncError } from './chesscom'
import { createGetGames } from './getGames'

beforeEach(() => Object.assign(api, { run: async () => {}, calls: [] }))

it('stays silent by itself unless games arrive', async () => {
  const saved = vi.fn()
  const { get, news } = createGetGames(() => new Set(), saved)
  await get('owner', true)
  expect(news.value).toBe('')
  api.run = async () => { throw new SyncError('offline') }
  await get('owner', true)
  expect(news.value).toBe('')
  api.run = async (save) => { await save([1]); await save([2]) }
  await get('owner', true)
  expect(news.value).toBe('2 new games')
  expect(saved).toHaveBeenLastCalledWith('owner', 0)
})

it('says what went wrong and keeps what arrived', async () => {
  const saved = vi.fn()
  const { get, news, busy } = createGetGames(() => new Set(), saved)
  api.run = async (save) => { await save([1]); throw new SyncError('busy') }
  expect(await get(' owner ')).toMatchObject({ name: false })
  expect(api.calls).toEqual(['owner'])
  expect([news.value, busy.value]).toEqual(['1 new game', false])
  api.run = async () => { throw new SyncError('unknown-user') }
  saved.mockClear()
  expect(await get('nobody')).toMatchObject({ name: true })
  // A wrong name must not become the owner's name.
  expect(saved).not.toHaveBeenCalled()
})

it('waits for a quiet request before starting another', async () => {
  let finish = () => {}
  api.run = () => new Promise<void>((resolve) => { finish = resolve })
  const { get, busy } = createGetGames(() => new Set(), () => {})
  const quiet = get('owner', true)
  await Promise.resolve()
  const asked = get('owner')
  expect([api.calls.length, busy.value]).toEqual([1, true])
  api.run = async () => {}
  finish()
  await Promise.all([quiet, asked])
  expect([api.calls.length, busy.value]).toEqual([2, false])
})
