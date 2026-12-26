<script setup lang="ts">
import { computed } from 'vue'
import { PIECES, type Piece } from './pieces'

/** A large chess piece for decoration, taken from a move name such as "Qxb7". */
const props = defineProps<{ san: string }>()

// Castling is a king move.
const shapes = computed(() => PIECES[(/^[KQRBNO]/.exec(props.san)?.[0].replace('O', 'K') ?? 'P') as Piece])
</script>

<template>
  <svg viewBox="0 0 45 45" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path v-for="d in shapes" :key="d" :d="d" /></svg>
</template>
