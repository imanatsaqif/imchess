<script setup lang="ts">
/** Big pieces in the style of the pawn on Home. All stand on its foot. --cut is the colour behind the piece. */
defineProps<{ kind: string }>()
</script>
<template>
  <svg viewBox="0 0 100 130" aria-hidden="true" fill="currentColor">
    <circle v-if="kind === 'pawn'" cx="50" cy="52" r="25" />
    <path v-else-if="kind === 'rook'" d="M17 22h17v13h8V22h16v13h8V22h17v32L70 77H30L17 54z" />
    <template v-else-if="kind === 'bishop'"><circle cx="50" cy="9" r="8" /><path d="M50 20c18 13 28 24 28 36 0 13-11 21-28 21S22 69 22 56c0-12 10-23 28-36z" /><path d="M55 54l17-19" fill="none" stroke="var(--cut)" stroke-width="7" /></template>
    <template v-else-if="kind === 'knight'"><path d="M31 77c0-13 7-19 15-26-7 4-13 6-20 8-9 2-14-4-13-12l2-6 24-21 3-17 14 13c22 5 31 28 22 61z" /><circle cx="45" cy="33" r="3.6" fill="var(--cut)" /></template>
    <template v-else-if="kind === 'king'"><path d="M44 0h12v10h11v12H56v12H44V22H33V10h11z" /><path d="M50 44c10-10 36-9 35 9-1 9-9 16-15 24H30c-6-8-14-15-15-24-1-18 25-19 35-9z" /></template>
    <template v-else><path d="M9 30l19 21 5-31 17 27 17-27 5 31 19-21-12 47H21z" stroke="currentColor" stroke-width="5" stroke-linejoin="round" /><circle v-for="[x, y] in [[8, 23], [32, 12], [68, 12], [92, 23]]" :key="x" :cx="x" :cy="y" r="7.5" /></template>
    <path d="M31 84h38c0 15 7 22 18 29q4 13-6 13H19q-10 0-6-13c11-7 18-14 18-29z" />
  </svg>
</template>
