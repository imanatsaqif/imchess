<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Chessground } from '@lichess-org/chessground'
import type { Api } from '@lichess-org/chessground/api'
import type { Key } from '@lichess-org/chessground/types'
import type { Color } from '../domain/analysis'

const props = defineProps<{
  fen: string
  orientation: Color
  label: string
  lastMove?: string[]
  check?: boolean
  /** Set once, when the board is created. */
  interactive?: boolean
  /** Moves the user may play now. */
  dests?: Map<string, string[]>
  /** Marks the last move as a best move or as the opponent's threat. */
  tone?: 'best' | 'threat'
}>()
const emit = defineEmits<{ move: [from: string, to: string] }>()

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

const el = ref<HTMLElement>()
let board: Api | undefined

function config() {
  const [from, to] = (props.lastMove ?? []) as Key[]
  const turnColor: Color = props.fen.split(' ')[1] === 'b' ? 'black' : 'white'
  return {
    fen: props.fen,
    orientation: props.orientation,
    turnColor,
    lastMove: props.lastMove as Key[] | undefined,
    check: props.check ? turnColor : false,
    highlight: { custom: new Map(props.tone && from ? [[from, `${props.tone}-from`], [to, props.tone]] : []) },
    movable: { free: false, color: props.dests ? turnColor : undefined, dests: props.dests as Map<Key, Key[]> | undefined },
    drawable: { enabled: false, visible: false },
    // A move being shown is slow enough to follow; a move by hand is not held up.
    animation: { enabled: !calm, duration: props.tone ? 450 : 150 },
  }
}

onMounted(() => {
  board = Chessground(el.value!, {
    ...config(),
    viewOnly: !props.interactive,
    coordinates: true,
    premovable: { enabled: false },
    events: { move: (from, to) => emit('move', from, to) },
  })
})
onBeforeUnmount(() => board?.destroy())
watch(() => ({ ...props }), () => board?.set(config()))
</script>

<template>
  <div ref="el" class="board" role="img" :aria-label="label" />
</template>

<style scoped>
.board { width: 100%; aspect-ratio: 1; }
</style>
