<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Chessground } from '@lichess-org/chessground'
import { read } from '@lichess-org/chessground/fen'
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
  /** Marks the last move as a best move, as the opponent's threat, or as neither. */
  tone?: 'best' | 'threat' | 'plain'
  /** A move to show faintly, without playing it. */
  ghost?: { from: string; to: string }
}>()
const emit = defineEmits<{ move: [from: string, to: string] }>()

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

const el = ref<HTMLElement>()
let board: Api | undefined

function config() {
  const ghost = props.ghost as { from: Key; to: Key } | undefined
  const pieces = ghost && read(props.fen)
  const piece = pieces?.get(ghost!.from)
  const [from, to] = (props.lastMove ?? []) as Key[]
  const turnColor: Color = props.fen.split(' ')[1] === 'b' ? 'black' : 'white'
  return {
    fen: props.fen,
    orientation: props.orientation,
    turnColor,
    lastMove: props.lastMove as Key[] | undefined,
    check: props.check ? turnColor : false,
    highlight: { custom: new Map<Key, string>(
      ghost ? [[ghost.from, 'ghost'], [ghost.to, 'ghost']] : props.tone && from ? [[from, `${props.tone}-from`], [to, props.tone]] : [],
    ) },
    movable: { free: false, color: props.dests ? turnColor : undefined, dests: props.dests as Map<Key, Key[]> | undefined },
    // On a capture the ghost is small, so the piece it takes stays readable.
    drawable: { enabled: false, autoShapes: piece ? [{ orig: ghost!.to, piece: { ...piece, scale: pieces!.has(ghost!.to) ? 0.5 : 1 } }] : [] },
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
.board { width: var(--board-size, 100%); aspect-ratio: 1; }
</style>
