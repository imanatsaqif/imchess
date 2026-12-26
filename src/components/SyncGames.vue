<script setup lang="ts">
import { computed, ref } from 'vue'
import { SyncError, syncGames, type SyncProblem } from '../services/chesscom'
import { addGames } from '../storage/games'

const props = defineProps<{ username: string; known: Set<string>; /** The page has no other main action, so the form may take that place. */ main: boolean }>()
const emit = defineEmits<{ username: [name: string]; saved: [] }>()

const name = ref(props.username)
const busy = ref(false)
const editing = ref(false)
const showForm = computed(() => editing.value || (!props.username && props.main))
const status = ref('')
const error = ref('')

const problems: Record<SyncProblem, string> = {
  'bad-username': 'Enter your Chess.com username: letters, numbers, - and _ only.',
  'unknown-user': 'Chess.com has no player with this username. Check the spelling.',
  offline: 'Could not reach Chess.com. Check your internet connection and try again.',
  busy: 'Chess.com is busy. Wait a minute, then try again.',
  failed: 'Chess.com did not send the games. Try again later, or paste a game instead.',
}

/** Also called by the main button on the home screen. */
function refresh() {
  name.value = props.username
  return sync()
}
defineExpose({ refresh, busy })

function toggleForm() {
  editing.value = !editing.value
  name.value = props.username
  error.value = ''
}

async function sync() {
  if (busy.value) return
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
    editing.value = false
    status.value = added ? `${count(added)} saved.` : 'No new games. A game you just played can take hours to appear. You can paste it instead.'
  } catch (e) {
    status.value = added ? `${count(added)} saved before it stopped.` : ''
    if (e instanceof SyncError && (e.problem === 'bad-username' || e.problem === 'unknown-user')) editing.value = true
    error.value = e instanceof SyncError ? problems[e.problem] : 'The games could not be saved on this device.'
  } finally {
    busy.value = false
  }
}

const count = (n: number) => (n === 1 ? '1 new game' : `${n} new games`)
</script>

<template>
  <div>
    <div class="links">
      <button v-if="username && !main" type="button" class="link" :disabled="busy" @click="refresh">Get new games</button>
      <button v-if="username || !main" type="button" class="link" :disabled="busy" :aria-expanded="editing" @click="toggleForm">{{ username ? 'Change name' : 'Add your Chess.com name' }}</button>
      <slot />
    </div>
    <form v-if="showForm" @submit.prevent="editing = true; sync()">
      <label for="username">Chess.com username</label>
      <input
        id="username" v-model="name" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" :disabled="busy"
        :aria-invalid="!!error" aria-describedby="sync-error" @input="error = ''"
      >
      <button :class="{ main }" :disabled="busy || !name.trim()">Get my games</button>
    </form>
    <p class="status" role="status">{{ status }}</p>
    <p id="sync-error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.links { display: flex; flex-wrap: wrap; justify-content: space-between; column-gap: .75rem; font-size: .875rem; }
form { display: grid; gap: .5rem; padding: .5rem 0; }
input { min-height: 52px; min-width: 0; padding: 0 .9rem; border: 2px solid var(--ink); border-radius: 12px; background: var(--card); color: inherit; font: inherit; }
p { margin: .25rem 0 .5rem; }
p:empty { display: none; }
.status { color: var(--muted); }
.error { color: var(--pink-text); }
</style>
