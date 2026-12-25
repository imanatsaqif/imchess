<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { Blunder, Color } from '../domain/analysis'
import type { Explanation } from '../domain/coach'
import type { SavedAnalysis } from '../domain/library'
import { moveLabel } from '../domain/moves'
import type { Game } from '../domain/pgn'
import BlunderReport from './BlunderReport.vue'
import ChessBoard from './ChessBoard.vue'
import GuessBlunder from './GuessBlunder.vue'

const props = defineProps<{ game: Game; owner?: Color; saved?: SavedAnalysis }>()
const emit = defineEmits<{ save: [analysis: SavedAnalysis]; close: [] }>()

/** Number of moves played: 0 is the starting position. */
const ply = ref(0)
const flipped = ref((props.owner ?? props.saved?.side) === 'black')
const listEl = ref<HTMLElement>()

/** The blunders being practised, and which one is open. */
const practice = shallowRef<{ side: Color; blunders: Blunder[]; index: number }>()
const analysis = shallowRef(props.saved)

const last = computed(() => props.game.moves.length)
const current = computed(() => props.game.moves[ply.value - 1])
const white = computed(() => `${props.game.white} (White)`)
const black = computed(() => `${props.game.black} (Black)`)
const summary = computed(() => [props.game.result, props.game.termination, props.game.date].filter(Boolean).join(' · '))
const position = computed(() => (current.value ? moveLabel(ply.value - 1, current.value.san) : 'Starting position'))
const rows = computed(() =>
  Array.from({ length: Math.ceil(last.value / 2) }, (_, i) => ({ n: i + 1, plies: [2 * i + 1, 2 * i + 2].filter((p) => p <= last.value) })),
)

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

function startPractice(side: Color, blunders: Blunder[], index: number) {
  practice.value = { side, blunders, index }
  window.scrollTo(0, 0)
}

function markReviewed(solved: boolean) {
  const p = practice.value!
  const { ply } = p.blunders[p.index]
  const { reviewed } = analysis.value!
  if (solved || !reviewed[ply]) keep({ ...analysis.value!, reviewed: { ...reviewed, [ply]: solved ? 'solved' : 'shown' } })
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
  // Scroll only the move list, never the page.
  const list = listEl.value
  const item = list?.querySelector<HTMLElement>('[aria-current]')
  if (list) list.scrollTop = item ? item.offsetTop - list.clientHeight / 2 : 0
})
</script>

<template>
  <GuessBlunder
    v-if="practice" :key="practice.blunders[practice.index].ply"
    :game="game" :side="practice.side" :blunder="practice.blunders[practice.index]"
    :position="`Blunder ${practice.index + 1} of ${practice.blunders.length}`"
    :has-next="practice.index + 1 < practice.blunders.length"
    :explanation="analysis?.explanations?.[practice.blunders[practice.index].ply]"
    @reviewed="markReviewed" @explained="keepExplanation" @next="open(practice.index + 1)" @close="closePractice"
  />
  <!-- Hidden, not removed, so the analysis results are kept. -->
  <section v-show="!practice" aria-label="Game">
    <p class="player">{{ flipped ? white : black }}</p>
    <ChessBoard
      :fen="current?.fen ?? game.startFen" :orientation="flipped ? 'black' : 'white'"
      :last-move="current && [current.from, current.to]" :check="current?.check" :label="`Chess board, ${position}`"
    />
    <p class="player">{{ flipped ? black : white }}</p>

    <p class="position" role="status">{{ position }}</p>
    <div class="controls">
      <button aria-label="First position" :disabled="ply === 0" @click="go(0)">|&lt;</button>
      <button aria-label="Previous move" :disabled="ply === 0" @click="go(ply - 1)">&lt;</button>
      <button aria-label="Next move" :disabled="ply === last" @click="go(ply + 1)">&gt;</button>
      <button aria-label="Last position" :disabled="ply === last" @click="go(last)">&gt;|</button>
      <button @click="flipped = !flipped">Flip</button>
    </div>

    <BlunderReport
      :game="game" :owner="owner" :saved="analysis" @side="setSide" @practice="startPractice"
      @found="(side, blunders) => keep({ side, blunders, reviewed: {} })"
    />

    <ol ref="listEl" class="moves" aria-label="Moves">
      <li v-for="row in rows" :key="row.n">
        <span>{{ row.n }}.</span>
        <button v-for="p in row.plies" :key="p" :aria-current="p === ply ? 'step' : undefined" @click="go(p)">{{ game.moves[p - 1].san }}</button>
      </li>
    </ol>
    <p class="summary">{{ summary }}</p>
    <button @click="$emit('close')">Back to your games</button>
  </section>
</template>

<style scoped>
.player { margin: .25rem 0; overflow-wrap: anywhere; }
.position { margin: .5rem 0; font-weight: 600; text-align: center; }
.controls { display: grid; grid-template-columns: repeat(5, 1fr); gap: .4rem; }
.controls button { padding: 0; }
.moves { position: relative; max-height: 14rem; overflow-y: auto; margin: .75rem 0; padding: .25rem; list-style: none; border: 1px solid var(--line); border-radius: 8px; background: var(--card); }
.moves li { display: grid; grid-template-columns: 2.5rem 1fr 1fr; align-items: center; }
.moves span { color: var(--muted); text-align: right; padding-right: .5rem; }
.moves button { min-height: 44px; border: 0; text-align: left; color: inherit; }
.moves button[aria-current] { background: #ecd9c3; font-weight: 600; }
.summary { color: var(--muted); }
</style>
