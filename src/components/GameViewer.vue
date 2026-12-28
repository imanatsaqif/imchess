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

/** Number of moves played: 0 is the starting position. A game with something to review opens on its worst blunder. */
const ply = ref(props.saved && props.saved.side === (props.owner ?? props.saved.side) ? (toReview(props.saved)[0]?.ply ?? -1) + 1 : 0)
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
// The longest last, because it is cut off on a phone.
const summary = computed(() => [props.game.result, props.game.date, props.game.termination].filter(Boolean).join(' · '))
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

onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
async function centre() {
  await nextTick()
  // Scroll only the move line, never the page.
  const list = listEl.value
  const item = list?.querySelector<HTMLElement>('[aria-current]')
  if (list) list.scrollLeft = item ? item.offsetLeft + (item.offsetWidth - list.clientWidth) / 2 : 0
}
watch([ply, practice], centre)
onMounted(() => {
  window.addEventListener('keydown', onKey)
  centre()
  // The fonts change the width of every move.
  document.fonts.ready.then(centre)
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
  <section v-show="!practice" class="board-screen" :class="{ blundered: blunderPlies.has(ply) }" aria-label="Game">
    <header>
      <button :aria-label="demo ? 'Back to the demo games' : 'Back to your games'" @click="$emit('close')">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 5l-7 7 7 7" /></svg>
      </button>
      <div class="name">{{ title }}<small>{{ summary }}</small></div>
      <button class="flip" aria-label="Flip the board" @click="flipped = !flipped"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 20V5M4 9l4-4 4 4M16 4v15M12 15l4 4 4-4" /></svg></button>
    </header>

    <BlunderReport
      :game="game" :owner="owner" :saved="analysis" :ply="ply" @side="setSide" @practice="startPractice"
      @found="(side, blunders) => keep({ side, blunders, reviewed: {} })"
    >
      <ChessBoard
        :fen="current?.fen ?? game.startFen" :orientation="flipped ? 'black' : 'white'"
        :last-move="current && [current.from, current.to]" :check="current?.check" :label="`Chess board, ${position}`"
      />
      <p class="hidden" role="status">{{ position }}</p>
      <div class="steps">
        <button class="end" aria-label="First position" :disabled="ply === 0" @click="go(0)"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14M18 5l-7 7 7 7" /></svg></button>
        <ol ref="listEl" class="moves" aria-label="Moves">
          <li v-for="(move, i) in game.moves" :key="i">
            <span v-if="i % 2 === 0">{{ i / 2 + 1 }}.</span>
            <button :class="{ blunder: blunderPlies.has(i + 1) }" :aria-current="i + 1 === ply ? 'step' : undefined" @click="go(i + 1)">{{ move.san }}</button>
          </li>
        </ol>
        <button class="end" aria-label="Last position" :disabled="ply === last" @click="go(last)"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 5v14M6 5l7 7-7 7" /></svg></button>
      </div>
      <template #step>
        <HoldButton class="second hold" aria-label="Previous move" :disabled="ply === 0" @step="go(ply - 1)"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></HoldButton>
        <HoldButton class="second hold" aria-label="Next move" :disabled="ply === last" @step="go(ply + 1)"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></HoldButton>
      </template>
    </BlunderReport>
  </section>
</template>

<style scoped>
.board-screen > header { padding-right: .5rem; }
.name { line-height: 1.2; }
.name small { display: block; overflow: hidden; text-overflow: ellipsis; font-size: .8125rem; font-weight: 500; }
/* On the section, because a changing class on the board itself removes the board library's own. */
.blundered .board { --mark: var(--blunder-faint); }
.hidden { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); }
.end { flex: none; display: grid; place-items: center; width: 44px; min-height: 44px; margin: 0 -.5rem; padding: 0; border: 0; background: none; color: inherit; }
.moves { position: relative; flex: 1; min-width: 0; display: flex; gap: .125rem; margin: 0; padding: 0; overflow-x: auto; scrollbar-width: none; list-style: none; font: 700 .9375rem 'Source Code Pro', ui-monospace, monospace; }
.moves li { flex: none; display: flex; align-items: center; }
.moves span { padding-left: .5rem; opacity: .75; }
.moves button { min-width: 44px; min-height: 44px; padding: 0 .5rem; border: 0; background: none; color: inherit; font: inherit; }
.moves button:focus-visible { outline-offset: -3px; }
.moves .blunder { color: var(--blunder-light); }
.moves button[aria-current] { background: var(--second); color: var(--on-second); }
.moves .blunder[aria-current] { background: var(--blunder); color: var(--on-blunder); }
.hold { display: grid; place-items: center; }
/* Beside another button they keep one size, so stepping stays in one place. */
.board-screen .hold:has(~ :not(.hold)) { flex: 0 0 4rem; }
</style>
