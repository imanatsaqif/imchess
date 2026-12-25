<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue'
import { listGames, sideOf, toSavedGame, type SavedAnalysis, type SavedGame } from './domain/library'
import { parsePgn, type Game } from './domain/pgn'
import { addGames, loadGames, saveAnalysis } from './storage/games'
import GameList from './components/GameList.vue'
import GameViewer from './components/GameViewer.vue'
import PasteGame from './components/PasteGame.vue'
import SyncGames from './components/SyncGames.vue'

const NAME_KEY = 'imchess-username'

const username = ref('')
const games = shallowRef<SavedGame[]>()
const listed = computed(() => listGames(games.value ?? [], username.value))
const knownUrls = computed(() => new Set(games.value?.flatMap((g) => g.url ?? [])))
const current = shallowRef<{ saved: SavedGame; game: Game }>()
const storageError = ref('')
let listScroll = 0

async function reload() {
  try {
    games.value = await loadGames()
  } catch {
    games.value ??= []
    storageError.value = 'This browser is not letting the app read saved games. You can still paste a game, but it may not be kept.'
  }
}

function show(saved: SavedGame, game: Game) {
  listScroll = window.scrollY
  current.value = { saved, game }
  window.scrollTo(0, 0)
}

function openSaved(saved: SavedGame) {
  const parsed = parsePgn(saved.pgn)
  if (parsed.ok) show(saved, parsed.game)
}

async function openPasted(pgn: string, game: Game) {
  let saved = toSavedGame(pgn, game)
  try {
    // A game pasted again comes back with its earlier analysis.
    saved = (await addGames([saved])).stored[0]
    storageError.value = ''
  } catch {
    storageError.value = 'This game could not be saved on this device. You can still use it now.'
  }
  show(saved, game)
}

async function keepAnalysis(analysis: SavedAnalysis) {
  try {
    await saveAnalysis(current.value!.saved, analysis)
    storageError.value = ''
  } catch {
    storageError.value = 'The result could not be saved on this device. It is lost when you close this game.'
  }
}

async function close() {
  current.value = undefined
  await reload()
  await nextTick()
  window.scrollTo(0, listScroll)
}

function setUsername(name: string) {
  username.value = name
  try { localStorage.setItem(NAME_KEY, name) } catch { /* Only means typing it again next time. */ }
}

onMounted(() => {
  try { username.value = localStorage.getItem(NAME_KEY) ?? '' } catch { /* Storage blocked: start empty. */ }
  reload()
})
</script>

<template>
  <main>
    <h1>imChess</h1>
    <p v-if="storageError" class="storage-error" role="alert">{{ storageError }}</p>
    <GameViewer
      v-if="current" :key="current.saved.id"
      :game="current.game" :owner="sideOf(current.saved, username)" :saved="current.saved.analysis"
      @save="keepAnalysis" @close="close"
    />
    <!-- Hidden, not removed, so a sync keeps running while a game is open. -->
    <div v-show="!current">
      <SyncGames v-if="games" :username="username" :known="knownUrls" @username="setUsername" @saved="reload" />
      <details>
        <summary>Paste a game instead</summary>
        <PasteGame @open="openPasted" />
      </details>
      <GameList v-if="games" :games="listed" :username="username" @open="openSaved" />
    </div>
  </main>
</template>

<style scoped>
.storage-error { margin: 0 0 .75rem; color: #a32a1c; }
details { margin-top: .75rem; }
summary { min-height: 44px; padding: .5rem 0; color: #6b4120; cursor: pointer; }
</style>
