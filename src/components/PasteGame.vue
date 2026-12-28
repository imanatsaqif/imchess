<script setup lang="ts">
import { ref } from 'vue'
import { parsePgn, type Game, type PgnError } from '../domain/pgn'

const emit = defineEmits<{ open: [pgn: string, game: Game] }>()
const text = ref('')
const error = ref('')

const messages: Record<PgnError, string> = {
  empty: 'Paste a game first.',
  multiple: 'That is more than one game. Paste one at a time.',
  invalid: 'This is not a valid PGN. Copy the whole game again and paste it here.',
  unfinished: 'This game has no final result. Only finished games can be opened, to keep play fair.',
  'no-moves': 'This game has no moves.',
  unsupported: 'Only standard chess from the normal starting position is supported.',
}

function submit() {
  const result = parsePgn(text.value)
  if (result.ok) {
    emit('open', text.value, result.game)
    text.value = ''
  } else error.value = messages[result.error]
}
</script>

<template>
  <form @submit.prevent="submit">
    <label for="pgn">Paste a finished game (PGN)</label>
    <textarea
      id="pgn" v-model="text" rows="5" spellcheck="false" autocapitalize="off" autocomplete="off"
      :aria-invalid="!!error" aria-describedby="pgn-error" @input="error = ''"
    />
    <p id="pgn-error" class="error" role="alert">{{ error }}</p>
    <button class="main">Open game</button>
  </form>
</template>

<style scoped>
label { display: block; margin-bottom: .5rem; }
textarea { width: 100%; padding: .75rem; border: 2px solid var(--text); border-radius: 12px; background: var(--page); color: inherit; font: 16px/1.4 ui-monospace, monospace; resize: vertical; }
.error { min-height: 1.5rem; margin: .25rem 0 .75rem; color: var(--blunder-text); }
button { width: 100%; }
</style>
