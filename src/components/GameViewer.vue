<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { Blunder, Color } from '../domain/analysis'
import type { Explanation } from '../domain/coach'
import type { SavedAnalysis } from '../domain/library'
import type { MoveMade } from '../domain/log'
import { moveLabel } from '../domain/moves'
import type { Game } from '../domain/pgn'
import { dayNumber, recordReview, toReview } from '../domain/review'
import BlunderReport from './BlunderReport.vue'
import ChessBoard from './ChessBoard.vue'
import GuessBlunder from './GuessBlunder.vue'
import HoldButton from './HoldButton.vue'

const props = defineProps<{ game: Game; owner?: Color; saved?: SavedAnalysis; /** One of the demo games: nothing is stored and no AI is offered. */ demo?: boolean; /** Starts on the first blunder to review. */ review?: boolean; /** Another checked game has blunders to review. */ hasNext?: boolean }>()
const emit = defineEmits<{ save: [analysis: SavedAnalysis]; tried: [move: MoveMade]; nextGame: []; close: [] }>()

/** Number of moves played: 0 is the starting position. */
const ply = ref(0)
const flipped = ref((props.owner ?? props.saved?.side) === 'black')
const listEl = ref<HTMLElement>()

/** The blunders being practised, and which one is open. */
const practice = shallowRef<{ side: Color; blunders: Blunder[]; index: number }>()
const analysis = shallowRef(props.saved)

const last = computed(() => props.game.moves.length)
const current = computed(() => props.game.moves[ply.value - 1])
const title = computed(() => {
  const { white, black } = props.game
  return props.owner ? `vs ${props.owner === 'white' ? black : white}` : `${white} vs ${black}`
})
const summary = computed(() => [props.game.result, props.game.termination, props.game.date].filter(Boolean).join(' · '))
/** Marked in the move line, so the owner sees where the game turned. */
const blunderPlies = computed(() => new Set(analysis.value?.blunders.map((b) => b.ply + 1)))
const position = computed(() => (current.value ? moveLabel(ply.value - 1, current.value.san) + (blunderPlies.value.has(ply.value) ? ', blunder' : '') : 'Starting position'))

const go = (to: number) => { ply.value = Math.min(last.value, Math.max(0, to)) }

function setSide(side: Color) {
  flipped.value = side === 'black'
}

function keep(next: SavedAnalysis) {
  analysis.value = next
  emit('save', next)
}

function open(index: number) {
  if (!practice.value) return
  practice.value = { ...practice.value, index }
  window.scrollTo(0, 0)
}

/** Starts with one blunder and goes on with the rest not reviewed yet. */
function startPractice(first: Blunder) {
  const { side } = analysis.value!
  practice.value = { side, blunders: [first, ...toReview(analysis.value!).filter((b) => b.ply !== first.ply)], index: 0 }
  window.scrollTo(0, 0)
}
if (props.review && analysis.value) startPractice(toReview(analysis.value)[0])

function markReviewed(solved: boolean, firstTry: boolean) {
  const p = practice.value!
  keep(recordReview(analysis.value!, p.blunders[p.index].ply, solved, firstTry, dayNumber(new Date())))
}

function keepExplanation(explanation: Explanation) {
  const p = practice.value!
  keep({ ...analysis.value!, explanations: { ...analysis.value!.explanations, [p.blunders[p.index].ply]: explanation } })
}

function closePractice() {
  const p = practice.value!
  go(p.blunders[p.index].ply + 1)
  practice.value = undefined
}

function onKey(e: KeyboardEvent) {
  if (practice.value) return
  const to = { ArrowLeft: ply.value - 1, ArrowRight: ply.value + 1, Home: 0, End: last.value }[e.key]
  if (to === undefined || e.ctrlKey || e.altKey || e.metaKey) return
  // Arrow keys belong to the side choice while it has focus.
  if (e.target instanceof HTMLInputElement) return
  e.preventDefault()
  go(to)
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
watch([ply, practice], async () => {
  await nextTick()
  // Scroll only the move line, never the page.
  const list = listEl.value
  const item = list?.querySelector<HTMLElement>('[aria-current]')
  if (list) list.scrollLeft = item ? item.offsetLeft + (item.offsetWidth - list.clientWidth) / 2 : 0
})
</script>

<template>
  <GuessBlunder
    v-if="practice" :key="practice.blunders[practice.index].ply"
    :game="game" :side="practice.side" :blunder="practice.blunders[practice.index]"
    :demo="demo" :index="practice.index" :total="practice.blunders.length" :has-next-game="hasNext"
    :explanation="analysis?.explanations?.[practice.blunders[practice.index].ply]"
    @reviewed="markReviewed" @explained="keepExplanation" @tried="$emit('tried', $event)" @next="open(practice.index + 1)" @next-game="$emit('nextGame')" @close="closePractice"
  />
  <!-- Hidden, not removed, so the analysis results are kept. -->
  <section v-show="!practice" aria-label="Game">
    <header>
      <button class="back" :aria-label="demo ? 'Back to the demo games' : 'Back to your games'" @click="$emit('close')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 5l-7 7 7 7" /></svg>
      </button>
      <span>{{ title }}</span>
      <button class="flip" aria-label="Flip the board" @click="flipped = !flipped"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 20V5M4 9l4-4 4 4M16 4v15M12 15l4 4 4-4" /></svg></button>
    </header>

    <BlunderReport
      :game="game" :owner="owner" :saved="analysis" @side="setSide" @practice="startPractice"
      @found="(side, blunders) => keep({ side, blunders, reviewed: {} })"
    >
      <!-- The mark sits here, because a changing class on the board itself removes the board library's own. -->
      <div class="stage" :class="{ blundered: blunderPlies.has(ply) }">
        <ChessBoard
          :fen="current?.fen ?? game.startFen" :orientation="flipped ? 'black' : 'white'"
          :last-move="current && [current.from, current.to]" :check="current?.check" :label="`Chess board, ${position}`"
        />
      </div>
      <p class="hidden" role="status">{{ position }}</p>
      <ol ref="listEl" class="moves" aria-label="Moves">
        <li v-for="(move, i) in game.moves" :key="i">
          <span v-if="i % 2 === 0">{{ i / 2 + 1 }}.</span>
          <button :class="{ blunder: blunderPlies.has(i + 1) }" :aria-current="i + 1 === ply ? 'step' : undefined" @click="go(i + 1)">{{ move.san }}</button>
        </li>
      </ol>
      <div class="controls">
        <button aria-label="First position" :disabled="ply === 0" @click="go(0)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14M18 5l-7 7 7 7" /></svg></button>
        <HoldButton aria-label="Previous move" :disabled="ply === 0" @step="go(ply - 1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></HoldButton>
        <HoldButton aria-label="Next move" :disabled="ply === last" @step="go(ply + 1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></HoldButton>
        <button aria-label="Last position" :disabled="ply === last" @click="go(last)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 5v14M6 5l7 7-7 7" /></svg></button>
      </div>
    </BlunderReport>
    <p class="summary">{{ summary }}</p>
  </section>
</template>

<style scoped>
header { display: flex; align-items: center; gap: .25rem; height: 3.5rem; margin: 0 -1.25rem; padding: 0 .5rem; background: var(--work); color: var(--work-text); font-weight: 700; }
header span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
header :focus-visible { outline-color: var(--work-text); }
.back, .flip { flex: none; display: grid; place-items: center; width: 48px; padding: 0; border: 0; background: none; color: inherit; }
svg { width: 24px; fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
.stage { margin: 0 -1.25rem; background: var(--work); }
/* In steps of 8 pixels, as the board library draws it. */
/* Leaves room for the top, the move line and the buttons, so the whole game can be stepped through without scrolling. */
.board { width: round(down, clamp(15rem, 100dvh - 23rem, 100%), 8px); margin: 0 auto; }
/* The top is taller while a game is checked, or when it asks for the side. */
.hero:is(.running, :has(fieldset)) ~ .stage .board { width: round(down, clamp(15rem, 100dvh - 25.5rem, 100%), 8px); }
.blundered .board { --mark: var(--blunder-faint); }
.hidden { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); }
.moves { position: relative; display: flex; gap: .125rem; margin: 0 -1.25rem; padding: 0 1.25rem; overflow-x: auto; scrollbar-width: none; list-style: none; font: 700 .9375rem 'Source Code Pro', ui-monospace, monospace; }
.moves li { flex: none; display: flex; align-items: center; }
.moves span { padding-left: .5rem; color: var(--muted); }
.moves button { min-height: 44px; padding: 0 .5rem; border: 0; font: inherit; }
.moves .blunder { color: var(--blunder-text); }
.moves button[aria-current] { background: var(--best); color: var(--on-best); }
.moves .blunder[aria-current] { background: var(--blunder); color: var(--on-blunder); }
.controls { position: sticky; bottom: 0; z-index: 2; display: grid; grid-template-columns: 1fr 2fr 2fr 1fr; gap: .5rem; margin: 0 -1.25rem; padding: .25rem 1.25rem .625rem; background: var(--page); }
.controls button { display: grid; place-items: center; min-height: 60px; padding: 0; }
.summary { margin: 1.5rem 0 0; color: var(--muted); }
@media (max-height: 700px) { header { height: 2.75rem; } header button { min-height: 44px; } .board { width: round(down, clamp(15rem, 100dvh - 16rem, 100%), 8px); } .hero:is(.running, :has(fieldset)) ~ .stage .board { width: round(down, clamp(15rem, 100dvh - 21.5rem, 100%), 8px); } }
</style>
