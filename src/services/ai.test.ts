import { afterEach, expect, it, vi } from 'vitest'
import { askAi, type AiKeys } from './ai'

/** Answers each request in turn: a status, an error, or the AI's text. */
function serve(...answers: (number | Error | string)[]) {
  const models: string[] = []
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    models.push(JSON.parse(init.body as string).model)
    const a = answers.shift()
    if (a instanceof Error) throw a
    if (typeof a === 'number') return Response.json({ error: { message: a === 400 ? 'Please pass a valid API key' : 'x' } }, { status: a })
    return Response.json({ choices: [{ message: { content: a } }] })
  })
  return models
}
const both = { gemini: 'g', openrouter: 'o' }
const ask = (keys: AiKeys = both) =>
  askAi(keys, 'q', (t) => (t === 'bad' ? undefined : { t }), new AbortController().signal).catch((e) => e.problem)
afterEach(() => vi.unstubAllGlobals())

it('uses the first AI, and only that one, when it answers well', async () => {
  const models = serve('ok')
  expect(await ask()).toEqual({ t: 'ok', model: 'Gemini' })
  expect(models).toEqual(['gemini-3.6-flash'])
})

it('moves on after a limit, a dead connection or an answer that fails the check', async () => {
  const models = serve(429, 'bad', 429, new TypeError('net'), 'ok')
  expect(await ask()).toEqual({ t: 'ok', model: 'Gemma' })
  expect(models).toHaveLength(5)
})

it('does not retry a refused key, but still uses the backup', async () => {
  const models = serve(400, 'ok')
  expect(await ask()).toEqual({ t: 'ok', model: 'GLM' })
  expect(models).toEqual(['gemini-3.6-flash', 'z-ai/glm-5.3:free'])
})

it('reports the first problem when nothing works', async () => {
  serve(429, 500, 500)
  expect(await ask({ gemini: 'g' })).toBe('limit')
  serve(401)
  expect(await ask({ openrouter: 'o' })).toBe('bad-key')
  expect(await ask({})).toBe('no-key')
})
