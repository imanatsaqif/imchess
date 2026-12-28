<script setup lang="ts">
/** Below the top while there are no games yet: the other ways in. */
defineEmits<{ demo: []; paste: []; sync: [] }>()
</script>

<template>
  <section aria-label="Other ways to start">
    <button @click="$emit('demo')"><strong>Try the demo</strong><small>3 real games</small></button>
    <button @click="$emit('paste')"><strong>Paste a game</strong></button>
    <button @click="$emit('sync')"><strong>I use another device</strong></button>
    <p>Your games stay on this device.</p>
  </section>
</template>

<style scoped>
section { display: grid; gap: .625rem; padding: 1.25rem 0; }
button { display: flex; align-items: center; justify-content: space-between; gap: 1rem; min-height: 60px; padding: 0 1rem; border: 0; border-bottom: var(--edge) solid var(--card-edge); border-radius: 16px; background: var(--card); text-align: left; }
button:active { transform: var(--press); }
strong { font: 800 1.25rem/1.1 var(--display); letter-spacing: -.035em; }
small { color: var(--quiet); font-size: .875rem; font-weight: 500; }
p { margin: .5rem 0 0; color: var(--muted); font-size: .9375rem; }
@media (min-width: 900px) { section { grid-template-columns: minmax(0, 35rem); align-content: center; min-height: 100vh; } button { min-height: 72px; } }
</style>

