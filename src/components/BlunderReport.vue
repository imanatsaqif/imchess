<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { worst, type Blunder, type Color, type Progress } from '../domain/analysis'
import { moveLabel } from '../domain/moves'
import type { SavedAnalysis } from '../domain/library'
import type { Game } from '../domain/pgn'
import { analyzeGame, type Analysis } from '../services/analyzeGame'

const props = defineProps<{
  game: Game
  /** The owner's side when their username is in the game. */
  owner?: Color
  saved?: SavedAnalysis
}>()
const emit = defineEmits<{ side: [side: Color]; found: [side: Color, blunders: Blunder[]]; practice: [side: Color, blunders: Blunder[], index: number] }>()

const side = ref(props.owner ?? props.saved?.side)
const savedState = () => (side.value && props.saved?.side === side.value ? 'done' : 'idle')
const state = ref<'idle' | 'running' | 'done' | 'failed'>(savedState())
const progress = shallowRef<Progress>()
const blunders = computed(() => props.saved?.blunders ?? [])
const reviewed = computed(() => props.saved?.reviewed ?? {})
let analysis: Analysis | undefined

const showAll = ref(false)
const shown = computed(() => worst(blunders.value, showAll.value ? blunders.value.length : 3))
const status = computed(() => {
  const p = progress.value
  if (!p) return 'Loading the engine...'
  return p.stage === 'quick' ? 'Checking every move...' : 'Looking closer at likely blunders...'
})
const summary = computed(() => {
  const n = blunders.value.length
  if (!n) return 'No blunders found in this game.'
  if (n === 1) return '1 blunder found.'
  return n > 3 && !showAll.value ? `${n} blunders found. These are the 3 worst.` : `${n} blunders found, worst first.`
})
const moveName = (ply: number) => moveLabel(ply, props.game.moves[ply].san)

function choose(value: Color) {
  side.value = value
  state.value = savedState()
  emit('side', value)
}

async function start() {
  const player = side.value
  if (!player) return
  state.value = 'running'
  progress.value = undefined
  const run = (analysis = analyzeGame(props.game, player, (p) => { if (analysis === run) progress.value = p }))
  try {
    const found = await run.result
    if (analysis !== run) return
    emit('found', player, found)
    showAll.value = false
    state.value = 'done'
  } catch {
    if (analysis === run) state.value = 'failed'
  }
}

function cancel() {
  const run = analysis
  analysis = undefined
  run?.cancel()
  state.value = savedState()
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
      <p v-if="owner">You played {{ owner === 'white' ? 'White' : 'Black' }}.</p>
      <fieldset v-else>
        <legend>Which side did you play?</legend>
        <label v-for="c in (['white', 'black'] as const)" :key="c">
          <input type="radio" name="side" :value="c" :checked="side === c" @change="choose(c)">
          {{ c === 'white' ? 'White' : 'Black' }}
        </label>
      </fieldset>

      <div v-if="state === 'done'" role="status">
        <p class="summary">{{ summary }}</p>
        <p v-if="shown.length" class="hint">Tap one to find a safer move.</p>
        <ol v-if="shown.length">
          <li v-for="(b, i) in shown" :key="b.ply">
            <button @click="$emit('practice', side!, shown, i)">
              <strong>{{ moveName(b.ply) }}</strong>
              <span v-if="reviewed[b.ply]">{{ reviewed[b.ply] === 'solved' ? 'Solved' : 'Answer seen' }}</span>
              <span v-else>Lost {{ Math.round(b.drop) }} points</span>
            </button>
          </li>
        </ol>
        <button v-if="blunders.length > 3" class="all" @click="showAll = !showAll">{{ showAll ? 'Show only the 3 worst' : `Show all ${blunders.length} blunders` }}</button>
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
.all { width: 100%; margin-top: .5rem; }
.main { width: 100%; }
</style>
