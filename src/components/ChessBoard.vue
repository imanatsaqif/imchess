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
  arrow?: { from: string; to: string; color: 'green' | 'red' }
}>()
const emit = defineEmits<{ move: [from: string, to: string] }>()

const el = ref<HTMLElement>()
let board: Api | undefined

function config() {
  const turnColor: Color = props.fen.split(' ')[1] === 'b' ? 'black' : 'white'
  return {
    fen: props.fen,
    orientation: props.orientation,
    turnColor,
    lastMove: props.lastMove as Key[] | undefined,
    check: props.check ? turnColor : false,
    movable: { free: false, color: props.dests ? turnColor : undefined, dests: props.dests as Map<Key, Key[]> | undefined },
    drawable: {
      enabled: false,
      visible: true,
      autoShapes: props.arrow ? [{ orig: props.arrow.from as Key, dest: props.arrow.to as Key, brush: props.arrow.color }] : [],
    },
  }
}

onMounted(() => {
  board = Chessground(el.value!, {
    ...config(),
    viewOnly: !props.interactive,
    coordinates: true,
    animation: { duration: 150 },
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
