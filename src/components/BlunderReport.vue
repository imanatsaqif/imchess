<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { worst, type Blunder, type Color, type Progress } from '../domain/analysis'
import { moveLabel } from '../domain/moves'
import { pieceOf, type PieceName, type SavedAnalysis } from '../domain/library'
import type { Game } from '../domain/pgn'
import { toReview } from '../domain/review'
import { analyzeGame, type Analysis } from '../services/analyzeGame'
import BigPiece from './BigPiece.vue'

const props = defineProps<{
  game: Game
  /** The owner's side when their username is in the game. */
  owner?: Color
  saved?: SavedAnalysis
  /** The position on the board. */
  ply: number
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
/** The blunder just played on the board. */
const here = computed(() => blunders.value.find((b) => b.ply + 1 === props.ply))
/** The piece of the worst blunder, knocked over while there is something to review. A safe king without blunders. */
const art = computed<PieceName>(() => {
  if (state.value !== 'done') return 'knight'
  return blunders.value.length ? pieceOf(props.game.moves[worst(blunders.value, 1)[0].ply].san) : 'king'
})
const list = ref<HTMLDialogElement>()
const percent = (n: number) => `${Math.round(n)}%`
const status = computed(() => {
  const p = progress.value
  if (!p) return 'Loading the engine...'
  return p.stage === 'quick' ? 'Checking every move...' : 'Looking closer...'
})
const moveName = (ply: number) => moveLabel(ply, props.game.moves[ply].san)

function review(blunder: Blunder) {
  // Closed first, because the game is hidden while a blunder is open.
  list.value?.close()
  emit('practice', blunder)
}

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
  <div class="say">
    <BigPiece :key="art + state + !left.length" class="piece" :class="{ standing: state !== 'failed' && !left.length, clean: state === 'done' && !blunders.length }" :kind="art" />
    <div class="text" :class="[state, { wide: state === 'done' }]">
      <template v-if="state === 'running'">
        <h1 role="status">{{ status }}</h1>
        <p>Keep this page open. It takes up to 2 minutes.</p>
        <progress :value="progress?.done ?? 0" :max="progress?.total ?? 1" :aria-label="status" />
      </template>
      <template v-else>
        <h1 v-if="state === 'failed'" role="alert">The check stopped too early</h1>
        <h1 v-else-if="state === 'idle'">{{ owner ? 'Where did this game go wrong?' : 'Which side did you play?' }}</h1>
        <h1 v-else-if="blunders.length" class="total" role="status"><span>{{ blunders.length }}</span> {{ blunders.length === 1 ? 'blunder' : 'blunders' }}</h1>
        <h1 v-else class="none" role="status">No blunders in this game</h1>
        <p v-if="state === 'done' && here">Win chance from {{ percent(here.before) }} to {{ percent(here.after) }}.</p>
        <p v-else-if="state === 'done' && blunders.length && !left.length">All reviewed.</p>
        <p v-else-if="owner">You played {{ owner === 'white' ? 'White' : 'Black' }}.</p>
        <p v-else-if="state === 'done'">Your side:</p>
      </template>
      <div v-if="state !== 'running' && (!owner || (state === 'done' && blunders.length))" class="chips">
        <fieldset v-if="!owner">
          <legend>Which side did you play?</legend>
          <label v-for="c in (['white', 'black'] as const)" :key="c">
            <input type="radio" name="side" :value="c" :checked="side === c" @change="choose(c)">{{ c === 'white' ? 'White' : 'Black' }}
          </label>
        </fieldset>
        <button v-if="state === 'done' && blunders.length" class="second" aria-haspopup="dialog" @click="list!.showModal()">See the list</button>
      </div>
    </div>
  </div>

  <!-- The board and the moves. -->
  <slot />

  <div class="actions">
    <slot name="step" />
    <button v-if="state === 'running'" class="second" @click="cancel">Cancel</button>
    <button v-else-if="state !== 'done'" class="main" :disabled="!side" @click="start">{{ state === 'failed' ? 'Try again' : 'Find my blunders' }}</button>
    <button v-else-if="left.length" class="main" @click="review(left[0])">
      {{ left.length < blunders.length ? `Review ${left.length} more` : left.length === 1 ? 'Review it' : `Review all ${left.length}` }}
    </button>
  </div>

  <dialog ref="list" class="panel" aria-labelledby="blunder-list" @click.self="list!.close()">
    <button class="x" aria-label="Close" @click="list!.close()"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg></button>
    <h2 id="blunder-list">{{ blunders.length > 3 && !showAll ? 'The 3 worst' : 'Worst first' }}</h2>
    <ol>
      <li v-for="b in shown" :key="b.ply">
        <button class="thin" @click="review(b)">
          <span><strong>{{ moveName(b.ply) }}</strong><small>Win chance {{ percent(b.before) }} to {{ percent(b.after) }}</small></span>
          <small v-if="reviewed[b.ply]"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5.5 5.5L20 7" /></svg>{{ reviewed[b.ply] === 'solved' ? 'Solved' : 'Answer seen' }}</small>
          <small v-else class="open">To review</small>
        </button>
      </li>
    </ol>
    <button v-if="blunders.length > 3" class="second" @click="showAll = !showAll">{{ showAll ? 'Show only the 3 worst' : `Show all ${blunders.length} blunders` }}</button>
  </dialog>
</template>

<style scoped>
.piece.standing { color: var(--work-text); }
.piece.clean, .none { color: var(--best); }
.none { max-width: 15.5rem; }
.total { white-space: nowrap; }
.total span { font-size: 1.75em; line-height: .8; }
.chips { display: flex; gap: .5rem; margin-top: .5rem; }
.chips .second, label { min-height: 44px; border-radius: 14px; font-size: 1rem; white-space: nowrap; }
fieldset { display: flex; gap: .5rem; margin: 0; padding: 0; border: 0; }
legend, input { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); }
label { display: grid; place-items: center; padding: 0 .75rem; background: var(--soft); font-weight: 700; cursor: pointer; }
label:has(:checked) { background: var(--second); color: var(--on-second); }
label:has(:focus-visible) { outline: 3px solid currentColor; outline-offset: -5px; }
progress { appearance: none; display: block; width: 100%; height: 10px; margin-top: .5rem; border: 0; border-radius: 6px; overflow: hidden; background: var(--track); }
progress::-webkit-progress-bar { background: var(--track); }
progress::-webkit-progress-value { background: var(--best); }
progress::-moz-progress-bar { background: var(--best); }

h2 { margin: 0 3rem 1.25rem 0; font-size: 1.75rem; }
ol { display: grid; gap: .625rem; margin: 0; padding: 0; list-style: none; }
.thin small { display: flex; align-items: center; gap: .25rem; }
.thin span { min-width: 0; }
.thin span small { margin-top: .1875rem; color: inherit; }
.thin > small { flex: none; }
.thin .icon { width: 14px; stroke-width: 3; }
.thin .open { color: var(--todo); font-weight: 700; }
.panel > .second { width: 100%; min-height: 56px; margin-top: 1.25rem; background: var(--tint); }
@media (max-width: 899px) and (max-height: 700px) { .chips { margin-top: .25rem; } .total span { font-size: 1.5em; } }
/* Room for the big number of Home. */
@media (min-height: 820px) { .total span { display: block; margin: 0 0 .1em -.03em; font-size: 2.5em; } }
/* Three buttons need the room of the piece. */
@media (max-width: 899px) { .say:has(fieldset + .second) .piece { display: none; } }
@media (min-width: 900px) { .chips { margin-top: 1.25rem; } .total span { font-size: 1.5em; } .none { max-width: none; } .say .running h1 { font-size: min(3rem, 6vh); } .say .running { max-width: 20rem; } }
</style>
