import { expect, test, vi } from 'vitest'
import source from './sw.js?raw'

const SCOPE = 'https://example.test/imchess/'

function load() {
  const on: Record<string, (e: any) => void> = {}
  const self = {
    registration: { scope: SCOPE },
    addEventListener: (type: string, fn: (e: any) => void) => { on[type] = fn },
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
  }
  const caches = {
    open: async () => ({ match: async (url: string) => (url.endsWith('missing.js') ? undefined : `cached ${url}`) }),
    keys: async () => ['imchess-old', 'imchess-new', 'other-project'],
    delete: vi.fn(),
  }
  const network = async () => 'network'
  new Function('self', 'caches', 'fetch', source.replace('__VERSION__', 'new').replace('__FILES__', '[]'))(self, caches, network)
  const get = (url: string, method = 'GET'): Promise<unknown> | undefined => {
    let answer
    on.fetch({ request: { url, method }, respondWith: (r: Promise<unknown>) => { answer = r } })
    return answer
  }
  return { on, self, caches, get }
}

test('serves the app from the cache, also with a query', async () => {
  const { get } = load()
  expect(await get(SCOPE)).toBe(`cached ${SCOPE}index.html`)
  expect(await get(`${SCOPE}?source=x`)).toBe(`cached ${SCOPE}index.html`)
  expect(await get(`${SCOPE}engine-test.html`)).toBe(`cached ${SCOPE}engine-test.html`)
  expect(await get(`${SCOPE}missing.js`)).toBe('network')
})

test('leaves Chess.com, the AI services and other projects alone', () => {
  const { get } = load()
  expect(get('https://api.chess.com/pub/player/x/games/archives')).toBeUndefined()
  expect(get('https://generativelanguage.googleapis.com/v1beta/models', 'POST')).toBeUndefined()
  expect(get('https://example.test/other/')).toBeUndefined()
})

test('a new version waits until asked, then removes only its own old cache', async () => {
  const { on, self, caches } = load()
  expect(self.skipWaiting).not.toHaveBeenCalled()
  on.message({ data: 'activate' })
  expect(self.skipWaiting).toHaveBeenCalledOnce()
  let done
  on.activate({ waitUntil: (p: Promise<void>) => { done = p } })
  await done
  expect(caches.delete.mock.calls).toEqual([['imchess-old']])
})
