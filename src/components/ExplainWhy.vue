<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import type { Blunder } from '../domain/analysis'
import { coachPrompt, JSON_FORMAT, readAnswer, type Explanation } from '../domain/coach'
import type { Played } from '../domain/moves'
import { AiError, askAi, loadKeys, saveKeys, type AiProblem } from '../services/ai'

const props = defineProps<{ before: string; played: Played; blunder: Blunder; reason?: string; saved?: Explanation }>()
const emit = defineEmits<{ explained: [explanation: Explanation] }>()

const state = ref<'idle' | 'keys' | 'asking'>('idle')
const keys = ref(loadKeys())
const error = ref('')
const copied = ref('')
const stop = new AbortController()
onBeforeUnmount(() => stop.abort())

const problems: Record<AiProblem, string> = {
  'no-key': 'Add a key first.',
  'bad-key': 'The AI service refused your key. Check it under "AI keys".',
  limit: 'The free limit is used up for now. Try again later, or add a backup key under "AI keys".',
  offline: 'The AI did not answer. Check your internet connection and try again.',
  unclear: 'The AI gave an answer that does not fit this position, so it is not shown. Try again.',
  failed: 'The AI service has a problem. Try again later.',
}

async function explain() {
  error.value = ''
  if (!keys.value.gemini && !keys.value.openrouter) { state.value = 'keys'; return }
  state.value = 'asking'
  const { before, played, blunder, reason } = props
  try {
    const prompt = `${coachPrompt(before, played, blunder, reason)}\n${JSON_FORMAT}`
    emit('explained', await askAi(keys.value, prompt, (text) => readAnswer(text, before, played, blunder), stop.signal))
  } catch (e) {
    error.value = problems[e instanceof AiError ? e.problem : 'failed']
  }
  state.value = 'idle'
}

function keep() {
  keys.value = { gemini: keys.value.gemini?.trim(), openrouter: keys.value.openrouter?.trim() }
  try { saveKeys(keys.value) } catch { /* Only means pasting it again next time. */ }
  state.value = 'idle'
  if (!props.saved && (keys.value.gemini || keys.value.openrouter)) explain()
}

async function copy() {
  try {
    await navigator.clipboard.writeText(coachPrompt(props.before, props.played, props.blunder, props.reason))
    copied.value = 'Copied. Paste it into any AI chat.'
  } catch {
    copied.value = 'Copying did not work in this browser.'
  }
}
</script>

<template>
  <section class="why" aria-label="Explanation">
    <form v-if="state === 'keys'" @submit.prevent="keep">
      <p>Explanations come from a free AI service, using your own free key. One key is enough.</p>
      <label for="gemini">Gemini key (<a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">get one</a>)</label>
      <input id="gemini" v-model="keys.gemini" type="password" autocomplete="off" spellcheck="false">
      <label for="openrouter">OpenRouter key, backup (<a href="https://openrouter.ai/settings/keys" target="_blank" rel="noopener">get one</a>)</label>
      <input id="openrouter" v-model="keys.openrouter" type="password" autocomplete="off" spellcheck="false">
      <p class="hint">Keys stay in this browser. Only the position and moves are sent, never your name. Google may use what is sent to improve its products.</p>
      <button class="main">Save keys</button>
      <button type="button" @click="copy">Copy the question instead</button>
      <p v-if="copied" class="hint" role="status">{{ copied }}</p>
    </form>

    <p v-else-if="state === 'asking'" role="status">Asking the AI. This can take a minute...</p>

    <template v-else>
      <dl v-if="saved">
        <dt>Why your move was bad</dt><dd>{{ saved.bad }}</dd>
        <dt>Why the best move works</dt><dd>{{ saved.good }}</dd>
        <dt>Ask yourself next time</dt><dd>{{ saved.habit }}</dd>
      </dl>
      <button v-else class="explain" @click="explain">Explain why</button>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="saved" class="hint">Written by {{ saved.model }}, an AI. It can be wrong.</p>
      <button v-if="saved || error" class="link" @click="state = 'keys'">AI keys</button>
    </template>
  </section>
</template>

<style scoped>
.why { margin: .75rem 0; }
p { margin: 0 0 .5rem; }
dl { margin: 0 0 .5rem; padding: .75rem; border: 1px solid var(--line); border-radius: 8px; background: var(--card); }
dt { font-weight: 600; }
dd { margin: 0 0 .75rem; overflow-wrap: anywhere; }
dd:last-child { margin-bottom: 0; }
form { padding: .75rem; border: 1px solid var(--line); border-radius: 8px; background: var(--card); }
label { display: block; }
a { color: #6b4120; }
input { width: 100%; min-height: 48px; margin: .25rem 0 .75rem; padding: 0 .75rem; border: 1px solid var(--line); border-radius: 8px; background: var(--bg); color: inherit; font: inherit; }
form button { width: 100%; margin-top: .25rem; }
.explain { width: 100%; }
.hint { color: var(--muted); font-size: .9rem; }
.error { color: #a32a1c; }
.link { padding: 0 .25rem; border: 0; background: none; text-decoration: underline; }
</style>
