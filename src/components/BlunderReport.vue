<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { worst, type Blunder, type Color, type Progress } from '../domain/analysis'
import { moveLabel } from '../domain/moves'
import type { SavedAnalysis } from '../domain/library'
import type { Game } from '../domain/pgn'
import { toReview } from '../domain/review'
import { analyzeGame, type Analysis } from '../services/analyzeGame'
import PieceArt from './PieceArt.vue'

const props = defineProps<{
  game: Game
  /** The owner's side when their username is in the game. */
  owner?: Color
  saved?: SavedAnalysis
}>()
const emit = defineEmits<{ side: [side: Color]; found: [side: Color, blunders: Blunder[]]; practice: [first: Blunder] }>()

const side = ref(props.owner ?? props.saved?.side)
const savedState = () => (side.value && props.saved?.side === side.value ? 'done' : 'idle')
const state = ref<'idle' | 'running' | 'done' | 'failed'>(savedState())
const progress = shallowRef<Progress>()
const blunders = computed(() => props.saved?.blunders ?? [])
const reviewed = computed(() => props.saved?.reviewed ?? {})
let analysis: Analysis | undefined

const showAll = ref(false)
const shown = computed(() => worst(blunders.value, showAll.value ? blunders.value.length : 3))
const left = computed(() => (props.saved ? toReview(props.saved) : []))
const art = computed(() => {
  if (state.value !== 'done') return 'Nf3'
  return blunders.value.length ? props.game.moves[worst(blunders.value, 1)[0].ply].san : 'Q'
})
const percent = (n: number) => `${Math.round(n)}%`
const status = computed(() => {
  const p = progress.value
  if (!p) return 'Loading the engine...'
  return p.stage === 'quick' ? 'Checking every move...' : 'Looking closer at likely blunders...'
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
  <section class="hero" :class="state" aria-label="Blunders">
    <PieceArt :key="art" class="piece" :class="state === 'done' && (blunders.length ? 'fallen' : 'clean')" :san="art" />

    <template v-if="state === 'running'">
      <h1 role="status">{{ status }}</h1>
      <p>Keep this page open. It takes up to 2 minutes.</p>
      <progress :value="progress?.done ?? 0" :max="progress?.total ?? 1" :aria-label="status" />
      <button class="link" @click="cancel">Cancel</button>
    </template>

    <template v-else-if="state === 'done'">
      <h1 v-if="blunders.length" role="status"><span class="number">{{ blunders.length }}</span> {{ blunders.length === 1 ? 'blunder' : 'blunders' }}</h1>
      <h1 v-else class="none" role="status">No blunders in this game</h1>
      <p v-if="owner">You played {{ owner === 'white' ? 'White' : 'Black' }}.</p>
    </template>

    <template v-else>
      <h1 v-if="state === 'failed'" role="alert">The analysis stopped too early. Please try again.</h1>
      <h1 v-else>Where did this game go wrong?</h1>
      <p v-if="owner">You played {{ owner === 'white' ? 'White' : 'Black' }}.</p>
    </template>

    <fieldset v-if="!owner && state !== 'running'">
      <legend>Which side did you play?</legend>
      <label v-for="c in (['white', 'black'] as const)" :key="c">
        <input type="radio" name="side" :value="c" :checked="side === c" @change="choose(c)">
        {{ c === 'white' ? 'White' : 'Black' }}
      </label>
    </fieldset>
    <button v-if="state === 'idle' || state === 'failed'" class="main" :disabled="!side" @click="start">Find my blunders</button>
    <button v-else-if="state === 'done' && left.length" class="main" @click="$emit('practice', left[0])">
      {{ left.length < blunders.length ? `Review ${left.length} more` : left.length === 1 ? 'Review it' : `Review all ${left.length}` }}
    </button>
  </section>

  <!-- The board. -->
  <slot />

  <section v-if="state === 'done' && blunders.length" class="list" aria-label="Blunder list">
    <h2>{{ blunders.length > 3 && !showAll ? 'The 3 worst' : 'Worst first' }}</h2>
    <ol>
      <li v-for="b in shown" :key="b.ply">
        <button @click="$emit('practice', b)">
          <strong>{{ moveName(b.ply) }}</strong>
          <span v-if="reviewed[b.ply]" class="tag" :class="{ solved: reviewed[b.ply] === 'solved' }">{{ reviewed[b.ply] === 'solved' ? 'Solved' : 'Answer seen' }}</span>
          <span v-else class="drop" role="img" :aria-label="`Win chance from ${percent(b.before)} to ${percent(b.after)}`">{{ percent(b.before) }} → {{ percent(b.after) }}</span>
        </button>
      </li>
    </ol>
    <button v-if="blunders.length > 3" class="link" @click="showAll = !showAll">{{ showAll ? 'Show only the 3 worst' : `Show all ${blunders.length} blunders` }}</button>
  </section>
</template>

<style scoped>
.hero { position: relative; display: flex; flex-direction: column; justify-content: flex-end; min-height: 11.5rem; margin: -1px -1.25rem 0; padding: .25rem 1.25rem .875rem; overflow: hidden; background: var(--work); color: var(--work-text); }
.hero :focus-visible { outline-color: var(--work-text); }
.hero > :not(.piece) { position: relative; }
h1 { max-width: 15rem; padding: 0; font-size: 1.75rem; line-height: 1.05; text-wrap: balance; }
.hero h1:has(.number) { white-space: nowrap; }
.number { margin-left: -.04em; color: var(--blunder-light); font-size: 4.5rem; line-height: .9; }
.none { color: var(--best); }
.hero p { max-width: 13rem; margin: .25rem 0 0; text-wrap: pretty; overflow-wrap: anywhere; }
.hero .main { width: 100%; margin-top: .75rem; }
.hero .link { align-self: flex-start; color: inherit; }
.piece { position: absolute; top: -.75rem; right: -3rem; width: min(13rem, 44vw); rotate: 8deg; fill: var(--work-text); stroke: var(--work); }
.clean { fill: var(--best); }
.fallen { top: 0; rotate: -68deg; fill: var(--blunder); animation: topple .7s cubic-bezier(.3, 0, .2, 1); }
@keyframes topple { from { rotate: 0deg; translate: 0 -1rem; } 70% { rotate: -74deg; } }
progress { appearance: none; width: 100%; height: 12px; margin: 1.25rem 0 .5rem; border: 0; border-radius: 6px; overflow: hidden; background: var(--track); }
progress::-webkit-progress-bar { background: var(--track); }
progress::-webkit-progress-value { background: var(--best); }
progress::-moz-progress-bar { background: var(--best); }
fieldset { display: flex; flex-wrap: wrap; gap: 0 1.5rem; margin: .75rem 0 0; padding: 0; border: 0; }
legend { padding: 0; }
label { display: inline-flex; align-items: center; gap: .5rem; min-height: 44px; font-weight: 700; }
input { width: 1.25rem; height: 1.25rem; margin: 0; accent-color: var(--best); }
.list { margin-top: 1.5rem; }
h2 { margin: 0 0 .25rem; }
ol { margin: 0; padding: 0; list-style: none; }
li + li { border-top: 2px solid var(--line); }
li button { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 1rem; min-height: 60px; padding: 0; border: 0; border-radius: 0; background: none; }
strong, .drop { font-family: 'Source Code Pro', ui-monospace, monospace; }
.drop { color: var(--blunder-text); }
.tag { padding: .375rem .75rem; border-radius: 99px; background: var(--tint); font-size: .875rem; }
.solved { background: var(--best); color: var(--on-best); }
/* On a short screen the board matters more than the drawing. */
@media (max-height: 700px) {
  .hero { min-height: 0; padding-bottom: .625rem; }
  .piece, .idle p, .done p { display: none; }
  h1 { max-width: none; font-size: 1.25rem; }
  .hero .main { min-height: 52px; margin-top: .5rem; }
  .done { flex-direction: row; align-items: center; justify-content: space-between; gap: 1rem; min-height: 4.5rem; }
  .done .main { width: auto; margin: 0; }
  .number { font-size: 2.75rem; }
}
@media (prefers-reduced-motion: reduce) { .fallen { animation: none; } }
</style>
