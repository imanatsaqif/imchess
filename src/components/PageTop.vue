<script setup lang="ts">
/** The top of a page that is not Home: the way back, big text and big pieces. Put it first in an element with the class
 * "sides", followed by one element with the rest. On a computer it is the left side. */
defineProps<{ title?: string; /** Left out when the page has one way on, at its end. */ back?: string }>()
defineEmits<{ back: [] }>()
</script>

<template>
  <header>
    <button v-if="back" @click="$emit('back')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 5l-7 7 7 7" /></svg>{{ back }}</button>
    <h1 tabindex="-1"><slot name="title">{{ title }}</slot></h1>
    <div class="pieces" aria-hidden="true"><slot /></div>
  </header>
</template>

<style scoped>
header { --cut: var(--work); position: relative; isolation: isolate; min-height: 13.5rem; margin: 0 -1.25rem; padding: 0 1.25rem 1.5rem; overflow: hidden; background: var(--work); color: var(--work-text); }
/* The chessboard of Home. */
header::before { content: ''; position: absolute; inset: -40%; z-index: -2; pointer-events: none; rotate: -10deg; background: conic-gradient(color-mix(in srgb, var(--work-text) 6%, transparent) 25%, transparent 0 50%, color-mix(in srgb, var(--work-text) 6%, transparent) 0 75%, transparent 0) 50% 50% / 144px 144px; }
button { display: flex; align-items: center; gap: .75rem; min-height: 3.5rem; margin-left: -.25rem; padding: 0 .5rem 0 0; border: 0; background: none; color: inherit; }
button svg { width: 26px; fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
button:focus-visible { outline-color: currentColor; outline-offset: -4px; }
h1 { max-width: 13rem; margin-top: .75rem; padding: 0; font-size: clamp(2.5rem, 11.8vw, 2.875rem); line-height: .98; letter-spacing: -.04em; outline: none; }
.pieces { position: absolute; inset: 0; z-index: -1; pointer-events: none; }
/* They stand on the bottom edge, which hides their feet. */
.pieces :deep(svg) { position: absolute; bottom: -14px; transform-origin: 50% 90%; }
@media (min-width: 900px) {
  header { position: sticky; top: 0; height: 100vh; min-height: 32rem; margin: 0; padding: 1rem 1.5rem; }
  h1 { max-width: 7em; margin-top: min(3rem, 5vh); font-size: min(4rem, 8vh); }
}
</style>

<style>
@media (min-width: 900px) {
  #app:has(> main > .sides) { max-width: none; padding: 0; }
  #app:has(> main > .sides) .storage-error { margin: 0; }
  .sides { display: grid; grid-template-columns: var(--side) minmax(0, 1fr); }
}
</style>
