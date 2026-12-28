<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, watchEffect } from 'vue'
import { checkable, isUnchecked, listGames, sideOf, toSavedGame, type SavedAnalysis, type SavedGame } from './domain/library'
import type { MoveMade } from './domain/log'
import { parsePgn, type Game } from './domain/pgn'
import { dayNumber, findNew, findPuzzles, inDays, nextToReview, type Puzzle } from './domain/review'
import { createAutoCheck } from './services/autoCheck'
import { createGetGames, type GetProblem } from './services/getGames'
import { isDark } from './services/mode'
import { applyUpdate, updateReady } from './services/update'
import { addGames, loadGames, saveAnalysis } from './storage/games'
import { logMove } from './storage/log'
import DemoGames from './components/DemoGames.vue'
import FirstSteps from './components/FirstSteps.vue'
import GameList from './components/GameList.vue'
import GameViewer from './components/GameViewer.vue'
import HomeHero from './components/HomeHero.vue'
import HomeMenu, { type MenuView } from './components/HomeMenu.vue'
import HomeMessage, { type Message } from './components/HomeMessage.vue'
import NameForm from './components/NameForm.vue'
import PuzzleSession from './components/PuzzleSession.vue'
import SessionEnd, { type Result } from './components/SessionEnd.vue'
import SyncDevices from './components/SyncDevices.vue'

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
const toCheck = computed(() => checkable(games.value ?? [], username.value))
/** The puzzles being practised, fixed at the start so solving one does not shift the rest. */
const session = shallowRef<{ puzzles: Puzzle[]; fresh: boolean }>()
const results = shallowRef<Result[]>()
/** The last day a round of puzzles was finished. */
const practisedOn = ref(0)
const earned = computed(() => practisedOn.value === today.value && !puzzles.value.due.length && !!listed.value.length)
const hero = ref<InstanceType<typeof HomeHero>>()
const menu = ref<InstanceType<typeof HomeMenu>>()
const devices = ref<InstanceType<typeof SyncDevices>>()
const demo = ref(false)
const syncing = ref(false)
const storageError = ref('')
const logError = ref('')
const home = computed(() => !current.value && !session.value && !demo.value && !syncing.value)
let listScroll = 0
const { on: checking, busy: checkBusy, part: checkPart, failed: checkFailed, problem: checkProblem, ...checker } = createAutoCheck(() => username.value, reload, () => devices.value?.sync())

const { busy: getting, news, get } = createGetGames(() => knownUrls.value, onGot)
/** Tapping the app's icon often resumes it instead of opening it. */
const GET_AGAIN = 30 * 60_000
let gotAt = 0
const nameError = ref('')
const getProblem = ref<GetProblem>()

/** Without being asked, so only new games are worth a word. */
async function getQuietly() {
  if (!username.value || !home.value || Date.now() - gotAt < GET_AGAIN) return
  if (!(await get(username.value, true))) gotAt = Date.now()
}

async function getNew() {
  if (!username.value) return openMenu('name')
  getProblem.value = undefined
  getProblem.value = await get(username.value)
  offer()
}

async function getFor(name: string) {
  nameError.value = ''
  getProblem.value = undefined
  const problem = await get(name)
  // Part of the games may have arrived, and then the form is gone.
  if (problem && listed.value.length && !menu.value!.isOpen()) getProblem.value = problem
  else if (problem) nameError.value = problem.text
  else if (!listed.value.length) nameError.value = 'No finished games found for this name.'
  else menu.value!.close()
  offer()
}

/** After each month of games, and at the end. */
async function onGot(name: string, added: number) {
  // Set before the list reloads, because the list hides games of other usernames.
  setUsername(name)
  if (!added) return
  await reload()
  checker.wake()
  devices.value?.sync()
}

const checked = computed(() => toCheck.value.filter((g) => !isUnchecked(g, username.value)).length)
const unchecked = computed(() => toCheck.value.length - checked.value)
const notChecked = computed(() => checking.value && !checkBusy.value && !checkProblem.value ? Math.min(checkFailed.value, unchecked.value) : 0)
const progress = computed(() => {
  if (!checking.value || !unchecked.value || checkProblem.value || notChecked.value) return ''
  // This tab does not see the progress of another one.
  return checkBusy.value ? `Checking ${checked.value} of ${toCheck.value.length}` : 'Another tab is checking'
})
const checkState = computed(() => {
  if (!checking.value) return 'Off'
  if (checkProblem.value) return 'Stopped'
  return !toCheck.value.length || notChecked.value ? 'On' : unchecked.value ? `On, ${checked.value} of ${toCheck.value.length}` : 'On, all games checked'
})

/** Offers wait until Home opens or the owner taps something, so the list never moves by itself. Problems show at once. */
const offers = ref({ check: false, update: false })
const offer = () => { offers.value = { check: !checking.value && unchecked.value > 0, update: updateReady.value } }
// Right after the start is early enough.
watch(updateReady, () => { if (performance.now() < 3000) offer() })

const countGames = (n: number) => (n === 1 ? '1 game' : `${n} games`)
/** The one message on Home, the most important first. */
const message = computed<Message | undefined>(() => {
  if (storageError.value) return { title: "Your games can't be saved", text: storageError.value, bad: true }
  if (getProblem.value) {
    const { text, name } = getProblem.value
    return { title: 'Could not get new games', text, bad: true, button: name ? 'Change' : 'Try again', act: name ? () => openMenu('name') : getNew }
  }
  if (devices.value?.stopped) return { title: 'Sync stopped', text: devices.value.stopped, bad: true, button: 'Fix', act: openSync }
  if (checking.value && checkProblem.value) {
    const text = checkProblem.value === 'storage' ? 'The results could not be saved. This device may be out of space.' : 'The engine did not work. Finished games are saved.'
    return { title: 'Checking stopped', text, bad: true, button: 'Try again', act: checker.start }
  }
  if (notChecked.value) return { title: `${countGames(notChecked.value)} could not be checked`, bad: true, button: 'Try again', act: checker.start }
  if (offers.value.check && !checking.value && unchecked.value) return { title: `${countGames(unchecked.value)} not checked`, text: 'A computer is much faster than a phone.', button: 'Check', act: checker.start }
  if (offers.value.update && updateReady.value) return { title: 'New version ready', button: 'Update', act: applyUpdate }
  return undefined
})

const openMenu = (view?: MenuView) => menu.value!.open(view)

async function reload() {
  try {
    games.value = await loadGames()
  } catch {
    games.value ??= []
    storageError.value = 'This browser does not let the app read saved games. You can paste a game, but it may not be kept.'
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
    storageError.value = 'The result could not be saved. It is lost when you leave this screen.'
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
  hero.value?.leave()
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
  const finished = !!results.value
  hero.value?.stop()
  demo.value = false
  syncing.value = false
  current.value = undefined
  session.value = undefined
  results.value = undefined
  logError.value = ''
  news.value = ''
  getProblem.value = undefined
  offer()
  checkDay()
  // Before the first paint of Home, so the queen is not there already.
  await nextTick()
  if (finished && earned.value) hero.value?.crown()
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

// The bar above the page has the colour of the screen's top.
watchEffect(() => {
  void isDark.value // Runs this again when the mode changes.
  document.querySelector<HTMLMetaElement>('[name=theme-color]')!.content = getComputedStyle(document.documentElement).getPropertyValue(home.value ? '--home' : '--work')
})

/** The app can stay open past midnight. */
function checkDay() {
  today.value = dayNumber(new Date())
}

function onVisible() {
  checkDay()
  if (document.hidden || !home.value) return
  offer()
  getQuietly()
}

onBeforeUnmount(() => { document.removeEventListener('visibilitychange', onVisible); checker.dispose() })
onMounted(async () => {
  document.addEventListener('visibilitychange', onVisible)
  try {
    username.value = localStorage.getItem(NAME_KEY) ?? ''
    practisedOn.value = Number(localStorage.getItem(PRACTISED_KEY))
  } catch { /* Storage blocked: start empty. */ }
  checker.wake()
  await reload()
  offer()
  // After reading what is stored, so only new games are saved.
  getQuietly()
})
</script>

<template>
  <main :class="{ home }">
    <p v-if="(storageError || logError) && !demo && !home" class="storage-error" role="alert">{{ storageError || logError }}</p>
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
    <div v-show="home" class="page">
      <HomeHero
        ref="hero" :ready="!!games" :due="puzzles.due.length" :next-in="puzzles.next && puzzles.next - today" :fresh="fresh.length"
        :empty="!listed.length" :busy="getting" :earned="earned"
        @solve="practise(puzzles.due)" @review="practise(fresh, true)" @sync="getNew"
      >
        <NameForm :username="username" :busy="getting" :error="nameError" @submit="getFor" @edit="nameError = ''" />
      </HomeHero>
      <button class="dots" aria-label="Menu" aria-haspopup="dialog" @click="openMenu()"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.2" /><circle cx="12" cy="12" r="2.2" /><circle cx="19" cy="12" r="2.2" /></svg></button>
      <HomeMessage :message="message" :busy="getting" />
      <template v-if="games">
        <GameList v-if="listed.length" :games="listed" :username="username" :today="today" :busy="getting" :news="news" :progress="progress" @open="openSaved" @sync="getNew" />
        <FirstSteps v-else @demo="openDemo" @paste="openMenu('paste')" @sync="openSync" />
      </template>
      <HomeMenu
        ref="menu" :username="username" :sync="devices?.active ? devices.label || 'On' : 'Off'" :checking="checking" :check-state="checkState" :busy="getting" :name-error="nameError"
        @paste="openPasted" @name="getFor" @edit-name="nameError = ''" @open-sync="openSync" @check="$event ? checker.start() : checker.stop()" @demo="openDemo"
      />
    </div>
    <SyncDevices v-if="games" ref="devices" :username="username" :open="syncing" @synced="onSynced" @close="close" />
  </main>
</template>

<style scoped>
.storage-error { margin: 0 -1.25rem; padding: .75rem 1.25rem; background: var(--blunder); color: var(--on-blunder); }
/* On a board screen it lies over the name in the header, between the two buttons, so the board stays where it is. */
.storage-error:has(~ .board-screen) { position: absolute; z-index: 1; display: grid; align-items: center; width: calc(min(100vw, 32rem) - 8rem); min-height: 2.875rem; margin: 0 0 0 2.25rem; padding: 0 .625rem; border-radius: 0 0 12px 12px; font-size: .8125rem; font-weight: 700; line-height: 1.15; }
.page { position: relative; }
.dots { position: absolute; top: .5rem; right: -.625rem; display: grid; place-items: center; width: 48px; padding: 0; border: 0; background: none; color: var(--home-text); fill: currentColor; }
.dots svg { width: 26px; }
.dots:focus-visible { outline-color: currentColor; outline-offset: -4px; }
/* A computer: two sides. */
@media (min-width: 900px) {
  .page { display: grid; grid-template-columns: var(--side) minmax(0, 1fr); grid-template-rows: auto 1fr; }
  .page > .hero { grid-row: 1 / 3; }
  .page > :not(.hero, .dots, dialog) { grid-column: 2; width: 100%; max-width: 64rem; padding-inline: 2.5rem; }
  .storage-error:has(~ .board-screen) { width: calc(var(--side) - 8rem); min-height: 3.75rem; margin-left: 3.5rem; font-size: 1rem; }
  .dots { position: fixed; top: .875rem; right: auto; left: calc(var(--side) - 4.25rem); }
}
</style>
