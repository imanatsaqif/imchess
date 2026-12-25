import { Engine } from '../services/engine'
import { findBlunders, winChance } from '../domain/analysis'
import { drops } from './scoring'
import { gameName, san, uci } from './game'
import reference from './reference.json'

const BIG_DROP = 20
const LIMIT_S = 120
const SETTINGS = [200, 500, 1000]
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const buttons = $('buttons'), bar = $<HTMLProgressElement>('bar'), status = $('status'), out = $('out'), copy = $<HTMLButtonElement>('copy')

const label = (ply: number) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '...' : '.'}${san[ply]}`
const big = (ds: number[]) => ds.flatMap((d, i) => (d >= BIG_DROP ? [i] : []))
const list = (plies: number[], ds: number[]) => plies.map((p) => `${label(p)} (${ds[p].toFixed(0)})`).join(', ') || 'none'
const refDrops = drops(reference.scores.map((s) => winChance(s as Parameters<typeof winChance>[0])))
const refBig = big(refDrops)

const header = [
  `Game: ${gameName}, ${uci.length} plies`,
  `Reference: ${reference.movetime} ms per position on a PC, big drops: ${list(refBig, refDrops)}`,
  `Device: ${navigator.userAgent}`,
  `Cores: ${navigator.hardwareConcurrency}`,
]
const reports: string[] = []

async function run(engine: Engine, ms: number) {
  await engine.newGame()
  let hidden = document.hidden
  const onHide = () => { hidden ||= document.hidden }
  document.addEventListener('visibilitychange', onHide)
  const chances: number[] = [], depths: number[] = []
  const start = performance.now()
  try {
    for (let i = 0; i <= uci.length; i++) {
      const r = await engine.search(uci.slice(0, i), { ms })
      chances.push(winChance(r.score))
      depths.push(r.depth)
      bar.value = (i + 1) / (uci.length + 1)
      status.textContent = `${ms} ms: position ${i + 1} of ${uci.length + 1}`
    }
  } finally {
    document.removeEventListener('visibilitychange', onHide)
  }
  const seconds = (performance.now() - start) / 1000
  const ds = drops(chances), found = big(ds)
  const sorted = [...depths].sort((a, b) => a - b)
  reports.push([
    `--- ${ms} ms per position ---`,
    `Total: ${seconds.toFixed(1)} s (${seconds <= LIMIT_S ? 'within' : 'over'} ${LIMIT_S} s)`,
    `Projected for a 40-move game: ${((seconds / chances.length) * 81).toFixed(0)} s`,
    `Depth: median ${sorted[sorted.length >> 1]}, lowest ${sorted[0]}`,
    `Big drops: ${list(found, ds)}`,
    `Missed vs reference: ${list(refBig.filter((p) => !found.includes(p)), refDrops)}`,
    `Extra vs reference: ${list(found.filter((p) => !refBig.includes(p)), ds)}`,
    ...(hidden ? ['INVALID: the page was hidden during this run. Please repeat.'] : []),
  ].join('\n'))
}

/** What this PC found with the current SETTINGS. Update it whenever they change. */
const EXPECTED = '12.Bb5 29.0, 16.d3 26.9, 17.fxg5 20.2, 22.f8=Q 26.6, 25.Qc4 36.9, 34.Qc7+ 46.5, 35.Bc6 50.2'

/** The app's real blunder detection, to time it and compare this device with the PC. */
async function blunderCheck(engine: Engine) {
  let hidden = document.hidden, nodes = 0
  const onHide = () => { hidden ||= document.hidden }
  document.addEventListener('visibilitychange', onHide)
  const start = performance.now()
  try {
    const found = await findBlunders(uci, 'white', (m, n) => { nodes += n; return engine.search(m, { nodes: n }) }, (p) => {
      bar.value = p.done / p.total
      status.textContent = `${p.stage === 'quick' ? 'First' : 'Second'} look: ${p.done} of ${p.total}`
    })
    const seconds = (performance.now() - start) / 1000
    const result = found.map((b) => `${label(b.ply)} ${b.drop.toFixed(1)}`).join(', ')
    reports.push([
      '--- Blunder check, White ---',
      `Total: ${seconds.toFixed(1)} s (${seconds <= LIMIT_S ? 'within' : 'over'} ${LIMIT_S} s)`,
      `Work: ${(nodes / 1e6).toFixed(1)} million nodes, ${Math.round(nodes / seconds / 1000)} thousand per second`,
      `Found ${found.length}: ${result}`,
      `Same as the PC: ${result === EXPECTED ? 'yes' : `NO, the PC found ${EXPECTED}`}`,
      ...(hidden ? ['The page was hidden during this run, so the time is not reliable. Please repeat.'] : []),
    ].join('\n'))
  } finally {
    document.removeEventListener('visibilitychange', onHide)
  }
}

const text = () => [...header, ...reports].join('\n')

async function start(settings: number[]) {
  const all = buttons.querySelectorAll('button')
  all.forEach((b) => (b.disabled = true))
  let lock: WakeLockSentinel | undefined
  let engine: Engine | undefined
  try {
    lock = await navigator.wakeLock?.request('screen').catch(() => undefined)
    status.textContent = 'Loading engine (1.8 MB, can take a minute or more on a slow connection)...'
    const t = performance.now()
    engine = new Engine('./engine/stockfish-19-lite-single.js')
    await engine.init()
    reports.push(`Engine load: ${((performance.now() - t) / 1000).toFixed(1)} s, wake lock: ${lock ? 'on' : 'unavailable'}`)
    if (!settings.length) await blunderCheck(engine)
    for (const ms of settings) { await run(engine, ms); out.textContent = text() }
    status.textContent = 'Done. Copy the results and send them back.'
  } catch (e) {
    reports.push(`FAILED: ${e instanceof Error ? e.message : e}`)
    status.textContent = 'The test failed. Copy the results and send them back.'
  } finally {
    out.textContent = text()
    engine?.stop()
    await lock?.release()
    copy.disabled = false
    all.forEach((b) => (b.disabled = false))
  }
}

function addButton(name: string, settings: number[], main = false) {
  const b = document.createElement('button')
  b.textContent = name
  if (main) b.className = 'main'
  b.onclick = () => start(settings)
  buttons.append(b)
}

$('game').textContent = `Game: ${gameName}`
addButton('Blunder check', [], true)
addButton('All three time limits', SETTINGS)
SETTINGS.forEach((ms) => addButton(`Only ${ms / 1000} s`, [ms]))
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(text())
    status.textContent = 'Copied.'
  } catch {
    status.textContent = 'Copy failed. Select the text by hand.'
  }
}
