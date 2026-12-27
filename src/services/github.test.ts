import { afterEach, expect, it, vi } from 'vitest'
import { checkKey, keepAccess, loadAccess } from './github'

const KEY = 'github_pat_made_up_for_this_test'

function fake(isPrivate: boolean, status = 200) {
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) })
  const fetch = vi.fn(async (url: string) => Response.json(url.endsWith('/user') ? { login: 'someone' } : { private: isPrivate }, { status }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}
afterEach(() => vi.unstubAllGlobals())

it('keeps a key that reaches a private repository', async () => {
  const fetch = fake(true)
  keepAccess(await checkKey(` ${KEY}\n`))
  expect(loadAccess()).toEqual({ key: KEY, owner: 'someone' })
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(['https://api.github.com/user', 'https://api.github.com/repos/someone/imchess-data'])
})

it('refuses a public repository, a refused key and a key for every repository', async () => {
  fake(false)
  await expect(checkKey(KEY)).rejects.toMatchObject({ problem: 'public' })
  fake(true, 401)
  await expect(checkKey(KEY)).rejects.toMatchObject({ problem: 'bad-key' })
  const fetch = fake(true)
  await expect(checkKey('ghp_classic')).rejects.toMatchObject({ problem: 'not-a-key' })
  expect(fetch).not.toHaveBeenCalled()
})
