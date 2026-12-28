<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import type { Blunder } from '../domain/analysis'
import { coachPrompt, JSON_FORMAT, readAnswer, type Explanation } from '../domain/coach'
import type { Played } from '../domain/moves'
import { AiError, askAi, loadKeys, saveKeys, type AiProblem } from '../services/ai'

/** The optional AI, in a panel over the board. */
const props = defineProps<{ before: string; played: Played; blunder: Blunder; reason?: string; saved?: Explanation }>()
const emit = defineEmits<{ explained: [explanation: Explanation] }>()

const state = ref<'idle' | 'keys' | 'asking'>('idle')
const keys = ref(loadKeys())
const error = ref('')
const copied = ref('')
const dialog = ref<HTMLDialogElement>()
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

defineExpose({
  asking: computed(() => state.value === 'asking'),
  /** Asks at once, unless there is an answer already. */
  open() {
    copied.value = ''
    dialog.value!.showModal()
    if (!props.saved && state.value === 'idle') explain()
  },
})

function close() {
  dialog.value!.close()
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
  <dialog ref="dialog" class="panel" aria-labelledby="ai-title" @click.self="close">
    <button class="x" aria-label="Close" @click="close"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg></button>
    <form v-if="state === 'keys'" @submit.prevent="keep">
      <h2 id="ai-title">Ask an AI why</h2>
      <p><template v-if="!reason">The app found no reason it can prove for this one. </template>A free AI service can explain it, with your own free key. One key is enough.</p>
      <div class="label"><label for="gemini">Gemini key</label><a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" aria-label="Get a Gemini key">Get one<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9" /></svg></a></div>
      <input id="gemini" v-model="keys.gemini" type="password" autocomplete="off" spellcheck="false">
      <div class="label"><label for="openrouter">OpenRouter key, backup</label><a href="https://openrouter.ai/settings/keys" target="_blank" rel="noopener" aria-label="Get an OpenRouter key">Get one<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9" /></svg></a></div>
      <input id="openrouter" v-model="keys.openrouter" type="password" autocomplete="off" spellcheck="false">
      <button class="main">Save keys</button>
      <button type="button" class="second" @click="copy">Copy the question instead</button>
      <p class="hint" role="status">{{ copied }}</p>
      <p class="hint">Keys stay in this browser. Only the position and moves are sent, never your name. Google may use what is sent to improve its products.</p>
    </form>

    <div v-else-if="state === 'asking'" role="status">
      <h2 id="ai-title">Asking the AI...</h2>
      <p>This can take a minute. You can close this and go on, as long as you stay on this blunder.</p>
    </div>

    <template v-else>
      <h2 id="ai-title">{{ saved ? 'What the AI says' : 'No answer yet' }}</h2>
      <dl v-if="saved">
        <dt>Why your move was bad</dt><dd>{{ saved.bad }}</dd>
        <dt>Why the best move works</dt><dd>{{ saved.good }}</dd>
        <dt>Ask yourself next time</dt><dd>{{ saved.habit }}</dd>
      </dl>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="saved" class="hint">Written by {{ saved.model }}, an AI. It can be wrong.</p>
      <button v-else class="main" @click="explain">Ask again</button>
      <button class="second" @click="state = 'keys'">AI keys</button>
    </template>
  </dialog>
</template>

<style scoped>
.panel { --soft: var(--tint); font-weight: 500; }
h2 { margin: .5rem 3rem .75rem 0; font-size: 1.75rem; }
p { margin: 0 0 1rem; text-wrap: pretty; }
.main, .second { width: 100%; margin-bottom: .625rem; }
dl { margin: 0 0 .75rem; }
dt { font: 800 1.25rem/1.1 var(--display); letter-spacing: -.035em; }
dd { margin: .25rem 0 1.25rem; overflow-wrap: anywhere; }
.label { display: flex; align-items: center; justify-content: space-between; gap: 1rem; font-weight: 700; }
a { display: flex; align-items: center; gap: .25rem; min-height: 44px; color: var(--text); text-decoration: none; white-space: nowrap; }
a .icon { width: 20px; }
input { width: 100%; min-height: 56px; margin-bottom: .75rem; padding: 0 1rem; border: 2px solid var(--text); border-radius: 16px; background: var(--page); color: inherit; caret-color: currentColor; font: 700 1.125rem 'Instrument Sans', system-ui, sans-serif; }
.hint { margin-bottom: .75rem; color: var(--muted); font-size: .9375rem; }
.hint:empty { display: none; }
.error { padding: .75rem 1rem; border-radius: 10px; background: var(--blunder); color: var(--on-blunder); }
</style>
