import { ref } from 'vue'
import type { Blunder, Color } from '../domain/analysis'
import { nextToCheck, sideOf } from '../domain/library'
import { parsePgn, type Game } from '../domain/pgn'
import { loadGames, saveAnalysis } from '../storage/games'
import { analyzeGame, type Analysis } from './analyzeGame'

const KEY = 'imchess-checking'
/** Syncing sends every game, so not after each one. */
const SYNC_AFTER = 10
/** Failures in a row that mean the engine itself does not work. */
const GIVE_UP = 3

/** Checks stored games one after another while it is switched on, newest first. Each device has its own switch. */
export function createAutoCheck(username: () => string, saved: () => unknown, sync: () => unknown) {
  const read = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
  const on = ref(read())
  /** False while another tab does the work. */
  const busy = ref(false)
  /** How far the current game is, from 0 to 1. */
  const part = ref(0)
  const failed = ref(0)
  const problem = ref<'storage' | 'engine'>()
  const skipped = new Set<string>()
  let current: Analysis | undefined
  let running = false
  let again = false
  /** Changes when checking is stopped, so a cancelled game does not count as failed. */
  let stops = 0

  async function check(game: Game, side: Color): Promise<Blunder[] | undefined> {
    const mine = stops
    // Twice, because a phone that slept during a game can report a timeout.
    for (let attempt = 0; attempt < 2 && mine === stops; attempt++) {
      part.value = 0
      current = analyzeGame(game, side, (p) => { part.value = ((p.stage === 'deep' ? 1 : 0) + p.done / p.total) / 2 })
      try { return await current.result } catch { /* Try again. */ }
    }
  }

  async function checkAll() {
    const mine = stops
    let unsent = 0
    let failures = 0
    try {
      while (on.value && mine === stops) {
        const name = username()
        // Read again each time: a sync may have brought results from another device.
        const game = nextToCheck(await loadGames(), name, skipped)
        if (!game || mine !== stops) break
        const side = sideOf(game, name)!
        // Refuses unfinished games too, which says nothing about the engine.
        const parsed = parsePgn(game.pgn)
        const blunders = parsed.ok ? await check(parsed.game, side) : undefined
        if (mine !== stops) break
        if (!blunders) {
          skipped.add(game.id)
          failed.value = skipped.size
          if (parsed.ok && ++failures === GIVE_UP) { problem.value = 'engine'; break }
          continue
        }
        failures = 0
        await saveAnalysis(game, { side, blunders, reviewed: {} })
        part.value = 0
        await saved()
        if (++unsent === SYNC_AFTER) { unsent = 0; sync() }
      }
    } catch {
      problem.value = 'storage'
    }
    if (unsent) sync()
  }

  /** Goes on if there is something to check. Call it when games or the username may have changed. */
  async function wake() {
    if (!on.value || problem.value) return
    again = true
    if (running) return
    running = true
    // One tab at a time. Browsers also do not freeze a hidden tab that holds a lock.
    await navigator.locks.request(KEY, async () => {
      busy.value = true
      // Another tab may have stored results while this one waited.
      await saved()
      while (again && on.value && !problem.value) { again = false; await checkAll() }
      // Before the lock is given back, so a call in between is not lost.
      busy.value = running = false
    })
  }

  function set(value: boolean) {
    on.value = value
    problem.value = undefined
    failed.value = 0
    skipped.clear()
    if (value) { wake(); return }
    stops++
    current?.cancel()
  }

  function change(value: boolean) {
    try { localStorage.setItem(KEY, value ? '1' : '0') } catch { /* Only means switching it on again next time. */ }
    set(value)
  }

  // Switched in another tab.
  const onStorage = (e: StorageEvent) => { if (e.key === KEY && read() !== on.value) set(read()) }
  window.addEventListener('storage', onStorage)
  const dispose = () => { window.removeEventListener('storage', onStorage); stops++; on.value = false; current?.cancel() }

  return { on, busy, part, failed, problem, wake, start: () => change(true), stop: () => change(false), dispose }
}
