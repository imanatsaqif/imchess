<script setup lang="ts">
defineProps<{ done: number; total: number; on: boolean; busy: boolean; /** How far the current game is, from 0 to 1. */ part: number; failed: number; problem?: 'storage' | 'engine' }>()
defineEmits<{ start: []; stop: [] }>()
</script>

<template>
  <section v-if="total && (on || done < total)" aria-label="Checking your games">
    <template v-if="!on">
      <p><strong>{{ total - done }} {{ total - done === 1 ? 'game' : 'games' }} not checked</strong></p>
      <button type="button" @click="$emit('start')">{{ total - done === 1 ? 'Check it' : 'Check all' }}</button>
      <p class="note">Runs while the app is open. A computer is much faster than a phone.</p>
    </template>
    <template v-else-if="problem || (failed && !busy && done < total)">
      <p role="alert"><strong>{{ problem ? 'Checking stopped' : `${Math.min(failed, total - done)} ${Math.min(failed, total - done) === 1 ? 'game' : 'games'} could not be checked` }}</strong></p>
      <button type="button" @click="$emit('start')">Try again</button>
      <p v-if="problem" class="note">{{ problem === 'storage' ? 'The results could not be saved. This device may be out of space.' : 'The engine did not work. Finished games are saved.' }}</p>
      <button type="button" class="link off" @click="$emit('stop')">Turn off</button>
    </template>
    <template v-else>
      <p><strong>{{ done === total ? (total === 1 ? 'Your game is checked' : `All ${total} games checked`) : busy ? 'Checking your games' : 'Another tab is checking' }}</strong> <!-- This tab does not see the progress of another one. -->
        <span v-if="busy && done < total">{{ done }} of {{ total }}</span></p>
      <button type="button" class="link" @click="$emit('stop')">{{ done === total ? 'Turn off' : 'Stop' }}</button>
      <progress v-if="busy && done < total" :value="done + part" :max="total" aria-label="Games checked" />
      <p v-else-if="done === total" class="note">New games are checked too.</p>
    </template>
  </section>
</template>

<style scoped>
section { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: .25rem 1rem; margin: 0 0 .5rem; padding: .5rem 0; border-bottom: 2px solid var(--line); }
p { margin: 0; }
strong { font-size: 1.0625rem; }
span { color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
.off { justify-self: start; }
.note { grid-column: 1 / -1; color: var(--muted); font-size: .875rem; }
progress { grid-column: 1 / -1; appearance: none; width: 100%; height: 12px; margin-bottom: .5rem; border: 0; border-radius: 6px; overflow: hidden; background: var(--ink); }
progress::-webkit-progress-bar { background: var(--ink); }
progress::-webkit-progress-value { background: var(--lime); }
progress::-moz-progress-bar { background: var(--lime); }
</style>
