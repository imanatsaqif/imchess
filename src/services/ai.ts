export type AiKeys = { gemini?: string; openrouter?: string }
export type AiProblem = 'no-key' | 'bad-key' | 'limit' | 'offline' | 'unclear' | 'failed'

export class AiError extends Error {
  constructor(readonly problem: AiProblem) { super(problem) }
}

const KEYS = 'imchess-ai-keys'

export function loadKeys(): AiKeys {
  try { return JSON.parse(localStorage.getItem(KEYS) ?? '{}') } catch { return {} }
}
export const saveKeys = (keys: AiKeys) => localStorage.setItem(KEYS, JSON.stringify(keys))

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
const OPENROUTER = 'https://openrouter.ai/api/v1/chat/completions'

/** Tried in order: best explanations first, then faster models that are free more often. Gemini counts its limit per model. */
const ATTEMPTS: { by: keyof AiKeys; url: string; model: string; name: string }[] = [
  { by: 'gemini', url: GEMINI, model: 'gemini-3.6-flash', name: 'Gemini' },
  { by: 'gemini', url: GEMINI, model: 'gemini-3.5-flash-lite', name: 'Gemini Lite' },
  { by: 'gemini', url: GEMINI, model: 'gemini-3.1-flash-lite', name: 'Gemini Lite' },
  { by: 'openrouter', url: OPENROUTER, model: 'z-ai/glm-5.3:free', name: 'GLM' },
  { by: 'openrouter', url: OPENROUTER, model: 'google/gemma-4-31b-it:free', name: 'Gemma' },
]

async function ask(url: string, key: string, model: string, prompt: string, signal: AbortSignal): Promise<string> {
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], response_format: { type: 'json_object' }, reasoning_effort: 'low' }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(25_000)]),
    })
  } catch {
    throw new AiError('offline')
  }
  const body = await response.json().catch(() => undefined)
  if (response.ok) return body?.choices?.[0]?.message?.content ?? ''
  // Gemini answers 400, not 401, to a key it does not know.
  if ([401, 403].includes(response.status) || /api key/i.test(JSON.stringify(body) ?? '')) throw new AiError('bad-key')
  throw new AiError([402, 429].includes(response.status) ? 'limit' : 'failed')
}

/** Asks one AI after another until an answer passes the check. */
export async function askAi<T>(keys: AiKeys, prompt: string, check: (text: string) => T | undefined, signal: AbortSignal): Promise<T & { model: string }> {
  let first: AiProblem | undefined
  const refused = new Set<string>()
  for (const { by, url, model, name } of ATTEMPTS) {
    const key = keys[by]
    if (!key || refused.has(by)) continue
    try {
      const answer = check(await ask(url, key, model, prompt, signal))
      if (answer) return { ...answer, model: name }
      first ??= 'unclear'
    } catch (e) {
      if (signal.aborted) throw e
      const problem = e instanceof AiError ? e.problem : 'failed'
      if (problem === 'bad-key') refused.add(by)
      first ??= problem
    }
  }
  throw new AiError(first ?? 'no-key')
}
