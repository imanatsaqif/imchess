<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { listGames, sideOf, toSavedGame, type SavedAnalysis, type SavedGame } from './domain/library'
import { parsePgn, type Game } from './domain/pgn'
import { dayNumber, findPuzzles, inDays, type Puzzle } from './domain/review'
import { addGames, loadGames, saveAnalysis } from './storage/games'
import GameList from './components/GameList.vue'
import GameViewer from './components/GameViewer.vue'
import PasteGame from './components/PasteGame.vue'
import PuzzleSession from './components/PuzzleSession.vue'
import SyncGames from './components/SyncGames.vue'

const NAME_KEY = 'imchess-username'

const username = ref('')
const games = shallowRef<SavedGame[]>()
const listed = computed(() => listGames(games.value ?? [], username.value))
const knownUrls = computed(() => new Set(games.value?.flatMap((g) => g.url ?? [])))
const current = shallowRef<{ saved: SavedGame; game: Game }>()
const today = ref(dayNumber(new Date()))
const puzzles = computed(() => findPuzzles(listed.value, username.value, today.value))
/** The puzzles being practised, fixed at the start so solving one does not shift the rest. */
const session = shallowRef<Puzzle[]>()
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

async function keepAnalysis(saved: SavedGame, analysis: SavedAnalysis) {
  try {
    await saveAnalysis(saved, analysis)
    storageError.value = ''
  } catch {
    storageError.value = 'The result could not be saved on this device. It is lost when you leave this screen.'
  }
}

function practise() {
  listScroll = window.scrollY
  session.value = puzzles.value.due
  window.scrollTo(0, 0)
}

async function close() {
  current.value = undefined
  session.value = undefined
  checkDay()
  await reload()
  await nextTick()
  window.scrollTo(0, listScroll)
}

function setUsername(name: string) {
  username.value = name
  try { localStorage.setItem(NAME_KEY, name) } catch { /* Only means typing it again next time. */ }
}

/** The app can stay open past midnight. */
function checkDay() {
  today.value = dayNumber(new Date())
}

onBeforeUnmount(() => document.removeEventListener('visibilitychange', checkDay))
onMounted(() => {
  document.addEventListener('visibilitychange', checkDay)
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
      @save="keepAnalysis(current.saved, $event)" @close="close"
    />
    <PuzzleSession v-else-if="session" :puzzles="session" @save="keepAnalysis" @close="close" />
    <!-- Hidden, not removed, so a sync keeps running while a game is open. -->
    <div v-show="!current && !session">
      <section v-if="games?.some((g) => g.analysis)" class="puzzles" aria-labelledby="puzzles-title">
        <h2 id="puzzles-title">Puzzles from your blunders</h2>
        <button v-if="puzzles.due.length" class="main" @click="practise">{{ puzzles.due.length === 1 ? 'Solve 1 puzzle' : `Solve ${puzzles.due.length} puzzles` }}</button>
        <p v-else-if="puzzles.next">Done for today. The next puzzle comes {{ inDays(puzzles.next - today) }}.</p>
        <p v-else>Review a blunder in one of your games. It comes back here as a puzzle the next day.</p>
      </section>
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
h2 { margin: 0 0 .5rem; font-size: 1.15rem; }
.puzzles { margin-bottom: 1.25rem; }
.puzzles p { margin: 0; color: var(--muted); }
.puzzles button { width: 100%; }
details { margin-top: .75rem; }
summary { min-height: 44px; padding: .5rem 0; color: #6b4120; cursor: pointer; }
</style>
