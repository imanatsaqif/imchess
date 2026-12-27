<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { checkable, isUnchecked, listGames, sideOf, toSavedGame, type SavedAnalysis, type SavedGame } from './domain/library'
import type { MoveMade } from './domain/log'
import { parsePgn, type Game } from './domain/pgn'
import { dayNumber, findNew, findPuzzles, inDays, nextToReview, type Puzzle } from './domain/review'
import { createAutoCheck } from './services/autoCheck'
import { applyUpdate, updateReady } from './services/update'
import { addGames, loadGames, saveAnalysis } from './storage/games'
import { logMove } from './storage/log'
import CheckGames from './components/CheckGames.vue'
import DemoGames from './components/DemoGames.vue'
import GameList from './components/GameList.vue'
import GameViewer from './components/GameViewer.vue'
import PasteGame from './components/PasteGame.vue'
import PawnLogo from './components/PawnLogo.vue'
import PieceArt from './components/PieceArt.vue'
import PuzzleSession from './components/PuzzleSession.vue'
import SessionEnd, { type Result } from './components/SessionEnd.vue'
import SyncDevices from './components/SyncDevices.vue'
import SyncGames from './components/SyncGames.vue'

const NAME_KEY = 'imchess-username'
const PRACTISED_KEY = 'imchess-practised'

const username = ref('')
const games = shallowRef<SavedGame[]>()
const listed = computed(() => listGames(games.value ?? [], username.value))
const knownUrls = computed(() => new Set(games.value?.flatMap((g) => g.url ?? [])))
const current = shallowRef<{ saved: SavedGame; game: Game; /** Opens on its first blunder. */ review?: boolean }>()
const nextGame = computed(() => current.value && nextToReview(listed.value, current.value.saved.id, username.value))
const today = ref(dayNumber(new Date()))
const puzzles = computed(() => findPuzzles(listed.value, username.value, today.value))
const fresh = computed(() => findNew(listed.value, username.value))
const freshLabel = computed(() => (fresh.value.length === 1 ? 'Review 1 new blunder' : `Review ${fresh.value.length} new blunders`))
const toCheck = computed(() => checkable(games.value ?? [], username.value))
/** The puzzles being practised, fixed at the start so solving one does not shift the rest. */
const session = shallowRef<{ puzzles: Puzzle[]; fresh: boolean }>()
const results = shallowRef<Result[]>()
/** The last day a round of puzzles was finished. */
const practisedOn = ref(0)
const earned = computed(() => practisedOn.value === today.value && !puzzles.value.due.length)
const dueGames = computed(() => new Set(puzzles.value.due.map((p) => p.saved.id)).size)
const sync = ref<InstanceType<typeof SyncGames>>()
const devices = ref<InstanceType<typeof SyncDevices>>()
const pasting = ref(false)
const demo = ref(false)
const syncing = ref(false)
const storageError = ref('')
const logError = ref('')
let listScroll = 0
const { on: checking, busy: checkBusy, part: checkPart, failed: checkFailed, problem: checkProblem, ...checker } = createAutoCheck(() => username.value, reload, () => devices.value?.sync())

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

async function reviewNext() {
  // The list still holds this game's old reviews.
  await reload()
  const saved = nextGame.value
  const parsed = saved && parsePgn(saved.pgn)
  if (!parsed?.ok) return close()
  current.value = { saved: saved!, game: parsed.game, review: true }
  window.scrollTo(0, 0)
}

async function openPasted(pgn: string, game: Game) {
  let saved = toSavedGame(pgn, game)
  try {
    // A game pasted again comes back with its earlier analysis.
    saved = (await addGames([saved])).stored[0]
    checker.wake()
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

async function keepMove(gameId: string, move: MoveMade) {
  try {
    await logMove(gameId, move)
    logError.value = ''
  } catch {
    logError.value = 'That move was not saved to the log.'
  }
}

function practise(puzzles: Puzzle[], fresh = false) {
  listScroll = window.scrollY
  session.value = { puzzles, fresh }
  window.scrollTo(0, 0)
}

async function finish(done: Result[]) {
  checkDay()
  practisedOn.value = today.value
  try { localStorage.setItem(PRACTISED_KEY, String(today.value)) } catch { /* Only means the queen is gone after a restart. */ }
  // The new dates decide what comes back tomorrow.
  await reload()
  devices.value?.sync()
  results.value = done
  window.scrollTo(0, 0)
}

function openDemo() {
  listScroll = window.scrollY
  demo.value = true
  window.scrollTo(0, 0)
}

function openSync() {
  listScroll = window.scrollY
  syncing.value = true
  window.scrollTo(0, 0)
}

async function close() {
  demo.value = false
  syncing.value = false
  current.value = undefined
  session.value = undefined
  results.value = undefined
  logError.value = ''
  checkDay()
  await reload()
  devices.value?.sync()
  await nextTick()
  window.scrollTo(0, listScroll)
}

function setUsername(name: string) {
  username.value = name
  checker.wake()
  try { localStorage.setItem(NAME_KEY, name) } catch { /* Only means typing it again next time. */ }
}

/** Another device added something, or this device did. */
function onSynced(name: string) {
  if (!username.value && name) setUsername(name)
  reload()
  checker.wake()
}

function onNewGames() {
  reload()
  checker.wake()
  devices.value?.sync()
}

/** The app can stay open past midnight. */
function checkDay() {
  today.value = dayNumber(new Date())
}

onBeforeUnmount(() => { document.removeEventListener('visibilitychange', checkDay); checker.dispose() })
onMounted(() => {
  document.addEventListener('visibilitychange', checkDay)
  try {
    username.value = localStorage.getItem(NAME_KEY) ?? ''
    practisedOn.value = Number(localStorage.getItem(PRACTISED_KEY))
  } catch { /* Storage blocked: start empty. */ }
  reload()
  checker.wake()
})
</script>

<template>
  <main>
    <p v-if="(storageError || logError) && !demo" class="storage-error" role="alert">{{ storageError || logError }}</p>
    <DemoGames v-if="demo" @close="close" />
    <GameViewer
      v-else-if="current" :key="current.saved.id"
      :game="current.game" :owner="sideOf(current.saved, username)" :saved="current.saved.analysis"
      :review="current.review" :has-next="!!nextGame"
      @save="keepAnalysis(current.saved, $event)" @tried="keepMove(current.saved.id, $event)" @next-game="reviewNext" @close="close"
    />
    <SessionEnd
      v-else-if="results" :results="results" :tomorrow="findPuzzles(listed, username, today + 1).due"
      :next-in="puzzles.next && puzzles.next - today" @close="close"
    />
    <PuzzleSession v-else-if="session" :puzzles="session.puzzles" :fresh="session.fresh" @save="keepAnalysis" @tried="keepMove" @finish="finish" @close="close" />
    <!-- Hidden, not removed, so a sync keeps running while a game is open. -->
    <div v-show="!current && !session && !demo && !syncing">
      <section class="hero" aria-label="Puzzles">
        <h1 class="logo" aria-label="imChess"><PawnLogo />mChess</h1>
        <template v-if="games">
          <!-- The pawn stops one step short, and becomes a queen on a day its puzzles were all done. -->
          <div class="walker" :class="earned ? 'promoted' : puzzles.due.length || puzzles.next ? 'walking' : 'waiting'" :data-digits="puzzles.due.length ? String(puzzles.due.length).length : undefined"><PawnLogo class="pawn" /></div>
          <PieceArt v-if="earned" san="Q" class="queen" />
          <template v-if="puzzles.due.length">
            <h2><span class="count" :data-digits="String(puzzles.due.length).length">{{ puzzles.due.length }}</span> {{ puzzles.due.length === 1 ? 'puzzle due' : 'puzzles due' }}</h2>
            <p>From blunders in {{ dueGames }} of your games.</p>
            <button class="main" @click="practise(puzzles.due)">{{ puzzles.due.length === 1 ? 'Solve 1 puzzle' : `Solve ${puzzles.due.length} puzzles` }}</button>
            <button v-if="fresh.length" class="second" @click="practise(fresh, true)">{{ freshLabel }}</button>
          </template>
          <template v-else>
            <h2 class="words" :class="{ stacked: listed.length }">{{ puzzles.next ? 'Done for today' : listed.length ? 'No puzzles due' : 'Learn from your blunders' }}</h2>
            <p v-if="puzzles.next">The next puzzle comes {{ inDays(puzzles.next - today) }}.</p>
            <p v-else>The blunders you miss in a review come back here as puzzles.</p>
            <button v-if="fresh.length" class="main" @click="practise(fresh, true)">{{ freshLabel }}</button>
            <button v-else-if="username" class="main" :disabled="sync?.busy" @click="sync?.refresh()">Get new games</button>
            <button v-if="!listed.length" class="demo" @click="openDemo">Try the demo</button>
          </template>
        </template>
      </section>
      <p v-if="updateReady" class="update" role="status">A new version is ready. <button type="button" class="link" :disabled="sync?.busy" @click="applyUpdate">Update now</button></p>
      <CheckGames
        :done="toCheck.filter((g) => !isUnchecked(g, username)).length" :total="toCheck.length" :on="checking" :busy="checkBusy" :part="checkPart"
        :failed="checkFailed" :problem="checkProblem" @start="checker.start" @stop="checker.stop"
      />
      <SyncGames v-if="games" ref="sync" :username="username" :known="knownUrls" :main="!puzzles.due.length && !fresh.length" @username="setUsername" @saved="onNewGames">
        <button type="button" class="link" :aria-expanded="pasting" @click="pasting = !pasting">Paste a game</button>
      </SyncGames>
      <PasteGame v-show="pasting" @open="openPasted" />
      <p v-if="devices?.stopped" class="stopped" role="alert"><strong>Sync stopped.</strong> {{ devices.stopped }} <button type="button" class="link" @click="openSync">Fix sync</button></p>
      <GameList v-if="games" :games="listed" :username="username" @open="openSaved" />
      <div class="extras">
        <button v-if="listed.length" type="button" class="link" @click="openDemo">Open the demo</button>
        <button v-if="devices?.label" type="button" class="link sync" @click="openSync">{{ devices.label }}</button>
      </div>
    </div>
    <SyncDevices v-if="games" ref="devices" :username="username" :open="syncing" @synced="onSynced" @close="close" />
  </main>
</template>

<style scoped>
.storage-error { margin: 0 -1.25rem; padding: .75rem 1.25rem; background: var(--pink); color: #fff; }
.update { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; column-gap: .75rem; margin: 0 -1.25rem .5rem; padding: .25rem 1.25rem; background: var(--tint); }
.stopped { margin: 1rem -1.25rem 0; padding: .75rem 1.25rem .25rem; background: var(--pink); color: #fff; }
.stopped .link { display: block; color: inherit; }
.extras { display: flex; flex-wrap: wrap; justify-content: space-between; column-gap: .75rem; margin-top: .75rem; font-size: .875rem; }
.sync { font-variant-numeric: tabular-nums; }
.hero { position: relative; display: flex; flex-direction: column; min-height: 27rem; margin: 0 -1.25rem .5rem; padding: 0 1.25rem 1.5rem; overflow: hidden; background: var(--ink); color: #fff; }
.hero :focus-visible { outline-color: #fff; }
.hero > :not(.walker, .queen) { position: relative; }
.logo { font-size: 1.75rem; }
.logo svg { height: .82em; margin-right: .06em; fill: var(--lime); }
.hero h2 { margin: .5rem 0 0; font-size: 2.625rem; }
.hero h2.words { max-width: 14rem; margin-top: 2.5rem; font-size: 3.25rem; }
.hero p { text-wrap: balance; max-width: 14.5rem; margin: .75rem 0 1.25rem; font-size: 1.0625rem; }
/* One word on each line leaves the right side to the piece. */
.hero h2.stacked { max-width: 10rem; }
.hero .main { width: 100%; margin-top: auto; }
.hero .demo { min-height: 60px; margin-top: auto; border-radius: 16px; font-size: 1.125rem; }
.hero .second { min-height: 52px; margin-top: .75rem; }
.hero .main + .demo { margin-top: .75rem; }
.count { display: block; width: max-content; margin-left: -.04em; font-size: 13rem; line-height: .85; }
.count[data-digits='2'] { font-size: 9rem; line-height: 1; }
.count[data-digits='3'] { font-size: 6rem; line-height: 1.2; }
/* The piece is as tall as the text beside it (--h) and stands on the same line (--base): the first three
   lines of the heading, or the number of puzzles. Its right edge is level with the button.
   Everything shrinks towards one point near the top, so a smaller pawn is also further away. */
.walker { --h: 8.875rem; --base: 15.75rem; position: absolute; top: calc(var(--base) - 1.068 * var(--h)); right: calc(1.25rem - .283 * var(--h)); height: calc(var(--h) / .57); aspect-ratio: 3 / 4; transform-origin: 50% 9%; scale: .57; fill: var(--lime); pointer-events: none; }
.walker[data-digits='1'] { --h: 9.3125rem; --base: 14.875rem; }
.walker[data-digits='2'] { --h: 6.4375rem; --base: 12.3125rem; }
.walker[data-digits='3'] { --h: 4.3125rem; --base: 10.3125rem; }
.pawn { position: absolute; left: 50%; height: 100%; translate: -50%; transform-origin: 50% 100%; }
.waiting { fill: #fff; }
.walking { animation: walk 2.5s both; }
.walking .pawn { animation: land .3s .8s, land .3s 1.65s, land .3s 2.5s; }
.promoted { animation: walk 2.5s both, last-step .55s 2.85s; }
.promoted .pawn { opacity: 0; animation: stay 3.75s, land .3s .8s, land .3s 1.65s, land .3s 2.5s, crouch .35s 3.4s forwards; }
/* As tall as the pawn, and on the same line. */
.queen { position: absolute; top: 5.52rem; right: .43rem; width: 11.75rem; transform-origin: 50% 87%; fill: var(--lime); stroke: var(--ink); pointer-events: none; animation: crown 1s 3.7s both; }
/* Three hops: .3 to .8, 1.15 to 1.65 and 2 to 2.5 seconds. */
@keyframes walk {
  0% { scale: .16; opacity: 0; } 12% { scale: .16; opacity: 1; translate: 0; animation-timing-function: ease-out; }
  22% { scale: .21; translate: 0 -10.6%; animation-timing-function: ease-in; } 32%, 46% { scale: .26; translate: 0; animation-timing-function: ease-out; }
  56% { scale: .33; translate: 0 -14.5%; animation-timing-function: ease-in; } 66%, 80% { scale: .4; translate: 0; animation-timing-function: ease-out; }
  90% { scale: .485; translate: 0 -18%; animation-timing-function: ease-in; } 100% { scale: .57; translate: 0; }
}
@keyframes last-step { 0%, 100% { translate: 0; animation-timing-function: ease-out; } 50% { translate: 0 -18%; animation-timing-function: ease-in; } }
@keyframes land { 35% { transform: scale(1.12, .86); } }
@keyframes crouch { 100% { transform: scale(1.2, .78); } }
@keyframes stay { from, to { opacity: 1; } }
/* She starts where the pawn stood. */
@keyframes crown { 0% { opacity: 0; transform: translate(1.72rem) scale(.7); } 6% { opacity: 1; } 55% { transform: scale(1.04); } 100% { transform: none; } }
@media (prefers-reduced-motion: reduce) { .walking, .promoted, .walking .pawn, .promoted .pawn, .queen { animation: none; } }
</style>
