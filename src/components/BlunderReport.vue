<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { worst, type Blunder, type Color, type Progress } from '../domain/analysis'
import type { Game } from '../domain/pgn'
import { analyzeGame, type Analysis } from '../services/analyzeGame'

const props = defineProps<{ game: Game; ply: number }>()
const emit = defineEmits<{ side: [side: Color]; show: [ply: number] }>()

const side = ref<Color>()
const state = ref<'idle' | 'running' | 'done' | 'failed'>('idle')
const progress = shallowRef<Progress>()
const blunders = shallowRef<Blunder[]>([])
let analysis: Analysis | undefined

const top = computed(() => worst(blunders.value))
const status = computed(() => {
  const p = progress.value
  if (!p) return 'Loading the engine...'
  return p.stage === 'quick' ? 'Checking every move...' : 'Looking closer at likely blunders...'
})
const summary = computed(() => {
  const n = blunders.value.length
  if (!n) return 'No blunders found in this game.'
  if (n === 1) return '1 blunder found.'
  return n > 3 ? `${n} blunders found. These are the 3 worst.` : `${n} blunders found, worst first.`
})
const moveName = (ply: number) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '...' : '.'} ${props.game.moves[ply].san}`

function choose(value: Color) {
  side.value = value
  state.value = 'idle'
  emit('side', value)
}

async function start() {
  if (!side.value) return
  state.value = 'running'
  progress.value = undefined
  const run = (analysis = analyzeGame(props.game, side.value, (p) => { if (analysis === run) progress.value = p }))
  try {
    const found = await run.result
    if (analysis !== run) return
    blunders.value = found
    state.value = 'done'
  } catch {
    if (analysis === run) state.value = 'failed'
  }
}

function cancel() {
  const run = analysis
  analysis = undefined
  run?.cancel()
  state.value = 'idle'
}
onBeforeUnmount(cancel)
</script>

<template>
  <section class="report" aria-label="Blunders">
    <template v-if="state === 'running'">
      <p role="status">{{ status }}</p>
      <progress :value="progress?.done ?? 0" :max="progress?.total ?? 1" :aria-label="status" />
      <p class="hint">Keep this page open. It takes up to 2 minutes.</p>
      <button @click="cancel">Cancel</button>
    </template>

    <template v-else>
      <fieldset>
        <legend>Which side did you play?</legend>
        <label v-for="c in (['white', 'black'] as const)" :key="c">
          <input type="radio" name="side" :value="c" :checked="side === c" @change="choose(c)">
          {{ c === 'white' ? 'White' : 'Black' }}
        </label>
      </fieldset>

      <div v-if="state === 'done'" role="status">
        <p class="summary">{{ summary }}</p>
        <ol v-if="top.length">
          <li v-for="b in top" :key="b.ply">
            <button :aria-current="ply === b.ply + 1 ? 'step' : undefined" @click="$emit('show', b.ply + 1)">
              <strong>{{ moveName(b.ply) }}</strong>
              <span>Win chance {{ Math.round(b.before) }}% to {{ Math.round(b.after) }}%</span>
            </button>
          </li>
        </ol>
      </div>
      <template v-else>
        <p v-if="state === 'failed'" class="error" role="alert">The analysis stopped before it finished. Please try again.</p>
        <button class="main" :disabled="!side" @click="start">Find my blunders</button>
      </template>
    </template>
  </section>
</template>

<style scoped>
.report { margin: .75rem 0; padding: .75rem; border: 1px solid var(--line); border-radius: 8px; background: var(--card); }
p { margin: 0 0 .5rem; }
.summary { font-weight: 600; }
.hint { color: var(--muted); font-size: .9rem; }
.error { color: #a32a1c; }
progress { width: 100%; accent-color: var(--accent); }
fieldset { display: flex; flex-wrap: wrap; gap: 0 1.5rem; margin: 0 0 .5rem; padding: 0; border: 0; }
legend { padding: 0; }
label { display: inline-flex; align-items: center; gap: .5rem; min-height: 44px; }
input { width: 1.25rem; height: 1.25rem; accent-color: var(--accent); }
ol { margin: 0; padding: 0; list-style: none; display: grid; gap: .4rem; }
li button { width: 100%; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0 1rem; padding: .4rem .75rem; }
li button[aria-current] { background: #ecd9c3; }
.main { width: 100%; }
</style>
