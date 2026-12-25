<script setup lang="ts">
import { ref } from 'vue'
import { SyncError, syncGames, type SyncProblem } from '../services/chesscom'
import { addGames } from '../storage/games'

const props = defineProps<{ username: string; known: Set<string> }>()
const emit = defineEmits<{ username: [name: string]; saved: [] }>()

const name = ref(props.username)
const busy = ref(false)
const status = ref('')
const error = ref('')

const problems: Record<SyncProblem, string> = {
  'bad-username': 'Enter your Chess.com username: letters, numbers, - and _ only.',
  'unknown-user': 'Chess.com has no player with this username. Check the spelling.',
  offline: 'Could not reach Chess.com. Check your internet connection and try again.',
  busy: 'Chess.com is busy. Wait a minute, then try again.',
  failed: 'Chess.com did not send the games. Try again later, or paste a game instead.',
}

async function sync() {
  const player = name.value.trim()
  busy.value = true
  error.value = ''
  status.value = 'Getting your games...'
  let added = 0
  try {
    await syncGames(player, props.known, async (games) => {
      added += (await addGames(games)).added
      // Set before the list reloads, because the list hides games of other usernames.
      emit('username', player)
      emit('saved')
      status.value = `${count(added)} so far...`
    })
    emit('username', player)
    status.value = added ? `${count(added)} saved.` : 'No new games. A game you just played can take hours to appear. You can paste it instead.'
  } catch (e) {
    status.value = added ? `${count(added)} saved before it stopped.` : ''
    error.value = e instanceof SyncError ? problems[e.problem] : 'The games could not be saved on this device.'
  } finally {
    busy.value = false
  }
}

const count = (n: number) => (n === 1 ? '1 new game' : `${n} new games`)
</script>

<template>
  <form @submit.prevent="sync">
    <label for="username">Chess.com username</label>
    <div class="row">
      <input
        id="username" v-model="name" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" :disabled="busy"
        :aria-invalid="!!error" aria-describedby="sync-error" @input="error = ''"
      >
      <button class="main" :disabled="busy || !name.trim()">Get my games</button>
    </div>
    <p class="status" role="status">{{ status }}</p>
    <p id="sync-error" class="error" role="alert">{{ error }}</p>
  </form>
</template>

<style scoped>
label { display: block; margin-bottom: .5rem; }
.row { display: flex; gap: .5rem; }
input { flex: 1; min-width: 0; min-height: 48px; padding: 0 .75rem; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: inherit; font: inherit; }
p { margin: .5rem 0 0; }
p:empty { display: none; }
.status { color: var(--muted); }
.error { color: #a32a1c; }
</style>
