<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Chessground } from '@lichess-org/chessground'
import type { Api } from '@lichess-org/chessground/api'
import type { Key } from '@lichess-org/chessground/types'
import type { Game } from '../domain/pgn'
import BlunderReport from './BlunderReport.vue'

const props = defineProps<{ game: Game }>()
defineEmits<{ close: [] }>()

/** Number of moves played: 0 is the starting position. */
const ply = ref(0)
const flipped = ref(false)
const boardEl = ref<HTMLElement>()
const listEl = ref<HTMLElement>()
let board: Api | undefined

const last = computed(() => props.game.moves.length)
const current = computed(() => props.game.moves[ply.value - 1])
const white = computed(() => `${props.game.white} (White)`)
const black = computed(() => `${props.game.black} (Black)`)
const summary = computed(() => [props.game.result, props.game.termination, props.game.date].filter(Boolean).join(' · '))
const position = computed(() => {
  if (!current.value) return 'Starting position'
  const n = Math.ceil(ply.value / 2)
  return `${n}${ply.value % 2 ? '.' : '...'} ${current.value.san}`
})
const rows = computed(() =>
  Array.from({ length: Math.ceil(last.value / 2) }, (_, i) => ({ n: i + 1, plies: [2 * i + 1, 2 * i + 2].filter((p) => p <= last.value) })),
)

const go = (to: number) => { ply.value = Math.min(last.value, Math.max(0, to)) }

function config() {
  const move = current.value
  const turnColor = ply.value % 2 ? ('black' as const) : ('white' as const)
  return {
    fen: move?.fen ?? props.game.startFen,
    turnColor,
    orientation: flipped.value ? ('black' as const) : ('white' as const),
    lastMove: move ? [move.from as Key, move.to as Key] : undefined,
    check: move?.check ? turnColor : false,
  }
}

function onKey(e: KeyboardEvent) {
  const to = { ArrowLeft: ply.value - 1, ArrowRight: ply.value + 1, Home: 0, End: last.value }[e.key]
  if (to === undefined || e.ctrlKey || e.altKey || e.metaKey) return
  e.preventDefault()
  go(to)
}

onMounted(() => {
  board = Chessground(boardEl.value!, { ...config(), viewOnly: true, coordinates: true, animation: { duration: 150 } })
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  board?.destroy()
})
watch([ply, flipped], async () => {
  board?.set(config())
  await nextTick()
  // Scroll only the move list, never the page.
  const list = listEl.value
  const item = list?.querySelector<HTMLElement>('[aria-current]')
  if (list) list.scrollTop = item ? item.offsetTop - list.clientHeight / 2 : 0
})
</script>

<template>
  <section aria-label="Game">
    <p class="player">{{ flipped ? white : black }}</p>
    <div ref="boardEl" class="board" role="img" :aria-label="`Chess board, ${position}`" />
    <p class="player">{{ flipped ? black : white }}</p>

    <p class="position" role="status">{{ position }}</p>
    <div class="controls">
      <button aria-label="First position" :disabled="ply === 0" @click="go(0)">|&lt;</button>
      <button aria-label="Previous move" :disabled="ply === 0" @click="go(ply - 1)">&lt;</button>
      <button aria-label="Next move" :disabled="ply === last" @click="go(ply + 1)">&gt;</button>
      <button aria-label="Last position" :disabled="ply === last" @click="go(last)">&gt;|</button>
      <button @click="flipped = !flipped">Flip</button>
    </div>

    <BlunderReport :game="game" :ply="ply" @side="flipped = $event === 'black'" @show="go" />

    <ol ref="listEl" class="moves" aria-label="Moves">
      <li v-for="row in rows" :key="row.n">
        <span>{{ row.n }}.</span>
        <button v-for="p in row.plies" :key="p" :aria-current="p === ply ? 'step' : undefined" @click="go(p)">{{ game.moves[p - 1].san }}</button>
      </li>
    </ol>
    <p class="summary">{{ summary }}</p>
    <button @click="$emit('close')">Open another game</button>
  </section>
</template>

<style scoped>
.board { width: 100%; aspect-ratio: 1; }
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
