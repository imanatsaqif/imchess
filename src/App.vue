<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { listGames, sideOf, toSavedGame, type SavedAnalysis, type SavedGame } from './domain/library'
import { parsePgn, type Game } from './domain/pgn'
import { dayNumber, findPuzzles, inDays, type Puzzle } from './domain/review'
import { applyUpdate, updateReady } from './services/update'
import { addGames, loadGames, saveAnalysis } from './storage/games'
import DemoGames from './components/DemoGames.vue'
import GameList from './components/GameList.vue'
import GameViewer from './components/GameViewer.vue'
import PasteGame from './components/PasteGame.vue'
import PieceArt from './components/PieceArt.vue'
import PuzzleSession from './components/PuzzleSession.vue'
import SessionEnd, { type Result } from './components/SessionEnd.vue'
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
const results = shallowRef<Result[]>()
const dueGames = computed(() => new Set(puzzles.value.due.map((p) => p.saved.id)).size)
const sync = ref<InstanceType<typeof SyncGames>>()
const pasting = ref(false)
const demo = ref(false)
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

async function finish(done: Result[]) {
  checkDay()
  // The new dates decide what comes back tomorrow.
  await reload()
  results.value = done
  window.scrollTo(0, 0)
}

function openDemo() {
  listScroll = window.scrollY
  demo.value = true
  window.scrollTo(0, 0)
}

async function close() {
  demo.value = false
  current.value = undefined
  session.value = undefined
  results.value = undefined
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
    <p v-if="storageError && !demo" class="storage-error" role="alert">{{ storageError }}</p>
    <DemoGames v-if="demo" @close="close" />
    <GameViewer
      v-else-if="current" :key="current.saved.id"
      :game="current.game" :owner="sideOf(current.saved, username)" :saved="current.saved.analysis"
      @save="keepAnalysis(current.saved, $event)" @close="close"
    />
    <SessionEnd
      v-else-if="results" :results="results" :tomorrow="findPuzzles(listed, username, today + 1).due"
      :next-in="puzzles.next && puzzles.next - today" @close="close"
    />
    <PuzzleSession v-else-if="session" :puzzles="session" @save="keepAnalysis" @finish="finish" @close="close" />
    <!-- Hidden, not removed, so a sync keeps running while a game is open. -->
    <div v-show="!current && !session && !demo">
      <section class="hero" aria-label="Puzzles">
        <h1>imChess</h1>
        <template v-if="games">
          <PieceArt san="N" class="knight" :class="{ idle: !puzzles.due.length }" />
          <template v-if="puzzles.due.length">
            <h2><span class="count" :data-digits="String(puzzles.due.length).length">{{ puzzles.due.length }}</span> {{ puzzles.due.length === 1 ? 'puzzle due' : 'puzzles due' }}</h2>
            <p>From blunders in {{ dueGames }} of your games.</p>
            <button class="main" @click="practise">{{ puzzles.due.length === 1 ? 'Solve 1 puzzle' : `Solve ${puzzles.due.length} puzzles` }}</button>
          </template>
          <template v-else>
            <h2 class="words">{{ puzzles.next ? 'Done for today' : listed.length ? 'No puzzles due' : 'Learn from your blunders' }}</h2>
            <p v-if="puzzles.next">The next puzzle comes {{ inDays(puzzles.next - today) }}.</p>
            <p v-else>Review a blunder in one of your games. It comes back here as a puzzle the next day.</p>
            <button v-if="username" class="main" :disabled="sync?.busy" @click="sync?.refresh()">Get new games</button>
            <button v-if="!listed.length" class="demo" @click="openDemo">Try the demo</button>
          </template>
        </template>
      </section>
      <p v-if="updateReady" class="update" role="status">A new version is ready. <button type="button" class="link" :disabled="sync?.busy" @click="applyUpdate">Update now</button></p>
      <SyncGames v-if="games" ref="sync" :username="username" :known="knownUrls" :main="!puzzles.due.length" @username="setUsername" @saved="reload">
        <button type="button" class="link" :aria-expanded="pasting" @click="pasting = !pasting">Paste a game</button>
      </SyncGames>
      <PasteGame v-show="pasting" @open="openPasted" />
      <GameList v-if="games" :games="listed" :username="username" @open="openSaved" />
      <button v-if="listed.length" type="button" class="link" @click="openDemo">Open the demo</button>
    </div>
  </main>
</template>

<style scoped>
.storage-error { margin: 0 -1.25rem; padding: .75rem 1.25rem; background: var(--pink); color: #fff; }
.update { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; column-gap: .75rem; margin: 0 -1.25rem .5rem; padding: .25rem 1.25rem; background: var(--tint); }
.hero { position: relative; display: flex; flex-direction: column; min-height: 27rem; margin: 0 -1.25rem .5rem; padding: 0 1.25rem 1.5rem; overflow: hidden; background: var(--ink); color: #fff; }
.hero :focus-visible { outline-color: #fff; }
.hero > :not(.knight) { position: relative; }
.hero h2 { margin: .5rem 0 0; font-size: 2.625rem; }
.hero h2.words { max-width: 14rem; margin-top: 2.5rem; font-size: 3.25rem; }
.hero p { text-wrap: balance; max-width: 14.5rem; margin: .75rem 0 1.25rem; font-size: 1.0625rem; }
.hero .main { width: 100%; margin-top: auto; }
.hero .demo { min-height: 60px; margin-top: auto; border-radius: 16px; font-size: 1.125rem; }
.hero .main + .demo { margin-top: .75rem; }
.count { display: block; width: max-content; margin-left: -.04em; font-size: 13rem; line-height: .85; animation: pop .6s cubic-bezier(.2, 1.4, .4, 1); }
.count[data-digits='2'] { font-size: 9rem; line-height: 1; }
.count[data-digits='3'] { font-size: 6rem; line-height: 1.2; }
.knight { position: absolute; top: 3.5rem; right: -4.6rem; width: 15.6rem; rotate: 8deg; fill: var(--lime); stroke: var(--ink); pointer-events: none; animation: jump .8s ease-in; }
.knight.idle { fill: #fff; }
/* A knight's move: across, then down. */
@keyframes jump { 0% { translate: 12rem -6rem; animation-timing-function: cubic-bezier(.16, 1, .3, 1); } 45% { translate: 0 -6rem; } 72% { translate: 0; animation-timing-function: ease-out; } 85% { translate: 0 -.9rem; } }
@keyframes pop { from { transform: scale(.6); } }
@media (prefers-reduced-motion: reduce) { .count, .knight { animation: none; } }
</style>
