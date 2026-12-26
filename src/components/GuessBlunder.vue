<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import type { Blunder, Color } from '../domain/analysis'
import type { Explanation } from '../domain/coach'
import { describePunishment } from '../domain/fallback'
import { judgeGuess, type Verdict } from '../domain/guess'
import { isPromotion, legalMoves, moveLabel, playMove, type Played } from '../domain/moves'
import type { Game } from '../domain/pgn'
import { explainBlunder } from '../domain/reasons'
import { createGuessChecker } from '../services/guessChecker'
import ChessBoard from './ChessBoard.vue'
import ExplainWhy from './ExplainWhy.vue'
import PieceArt from './PieceArt.vue'

const props = defineProps<{ game: Game; side: Color; blunder: Blunder; index: number; total: number; explanation?: Explanation; puzzle?: boolean; note?: string }>()
const emit = defineEmits<{ reviewed: [solved: boolean, firstTry: boolean]; explained: [explanation: Explanation]; next: []; close: [] }>()

type State = 'guess' | 'promote' | 'checking' | 'wrong' | 'failed' | 'answer'
const state = ref<State>('guess')
const guess = shallowRef<Played>()
const pending = shallowRef<{ from: string; to: string }>()
const verdict = shallowRef<Verdict>()
const solved = ref(false)
let missed = false
/** The answer, one idea at a time. */
type View = 'best' | 'punishment' | 'why'
const at = ref(0)
const view = computed(() => views[at.value])
/** Moves of this step already played on the board. */
const step = ref(0)

const checker = createGuessChecker()
let alive = true
let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => { alive = false; checker.stop(); clearTimeout(timer) })

const { ply } = props.blunder
const played = props.game.moves[ply]
const before = props.game.moves[ply - 1]?.fen ?? props.game.startFen
const history = props.game.moves.slice(0, ply).map((m) => m.uci)
const dests = legalMoves(before)
const best = props.blunder.best ? playMove(before, props.blunder.best) : undefined
const views: View[] = best ? ['best', 'punishment', 'why'] : ['punishment', 'why']
const punishment = describePunishment(before, played.fen, props.blunder)
const line = punishment.moves
const reason = explainBlunder(before, played.uci, props.blunder)
const opponent = props.side === 'white' ? props.game.black : props.game.white
const percent = (n: number) => `${Math.round(n)}%`

// Gets the comparison ready while the user is thinking.
onMounted(() => { if (best) checker.evaluate([...history, best.uci]).catch(() => {}) })

/** The large piece beside the text. Its key restarts the motion when the subject changes. */
const art = computed(() => {
  if (state.value === 'wrong') return { key: guess.value!.uci, san: guess.value!.san }
  if (state.value !== 'answer') return { key: 'played', san: played.san }
  if (view.value === 'best') return { key: 'best', san: best!.san }
  if (view.value === 'punishment' && line.length) return { key: 'reply', san: line[0].san }
  return undefined
})

const board = computed(() => {
  if (state.value === 'answer') {
    const start = view.value === 'best' ? { fen: before } : played
    const shown = (view.value === 'best' ? [best!] : line)[step.value - 1]
    if (!shown) return 'from' in start ? { fen: start.fen, lastMove: [start.from, start.to], check: start.check } : start
    // In the punishment, the opponent moves first and the owner's moves come in between.
    const tone = view.value === 'best' || step.value % 2 === 0 ? ('best' as const) : ('threat' as const)
    return { fen: shown.fen, lastMove: [shown.from, shown.to], check: shown.check, tone }
  }
  if (guess.value && state.value !== 'guess') {
    return { fen: guess.value.fen, lastMove: [guess.value.from, guess.value.to], check: guess.value.check }
  }
  const last = props.game.moves[ply - 1]
  return { fen: before, lastMove: last && [last.from, last.to], check: last?.check }
})

function onMove(from: string, to: string) {
  if (isPromotion(before, from, to)) {
    pending.value = { from, to }
    state.value = 'promote'
  } else {
    submit(from + to)
  }
}

async function submit(uci: string) {
  const move = playMove(before, uci)
  if (!move) return
  guess.value = move
  verdict.value = undefined
  if (move.uci === played.uci) { reject(); return }
  if (move.uci === best?.uci) return finish(true)
  if (!best) { state.value = 'failed'; return }
  state.value = 'checking'
  try {
    const [afterBest, afterGuess] = await Promise.all([
      checker.evaluate([...history, best.uci]),
      checker.evaluate([...history, move.uci]),
    ])
    if (!alive) return
    verdict.value = judgeGuess(afterBest, afterGuess)
    if (verdict.value.passed) finish(true)
    else reject()
  } catch {
    if (alive) state.value = 'failed'
  }
}

function reject() {
  missed = true
  state.value = 'wrong'
}

function retry() {
  guess.value = undefined
  state.value = 'guess'
}

function finish(success: boolean) {
  solved.value = success
  goTo(0)
  // The best move is already on the board, so it is not played twice.
  if (best && guess.value?.uci === best.uci) show(1)
  state.value = 'answer'
  emit('reviewed', success, success && !missed)
}

function goTo(index: number) {
  at.value = index
  show(0)
  if (view.value === 'best' || line.length) play(0, 700)
  window.scrollTo(0, 0)
}

function show(moves: number) {
  clearTimeout(timer)
  step.value = moves
}

/** Shows the position before a move, then lets the piece play it. */
function play(move: number, wait = step.value === move ? 0 : 350) {
  show(move)
  timer = setTimeout(() => { step.value = move + 1 }, wait)
}

const nextLabel = computed(() => {
  const next = views[at.value + 1]
  if (next) return next === 'why' ? 'See why' : 'See what went wrong'
  if (props.index + 1 < props.total) return props.puzzle ? 'Next puzzle' : 'Next blunder'
  return props.puzzle ? 'See your result' : 'Back to the game'
})

function goNext() {
  if (views[at.value + 1]) goTo(at.value + 1)
  else if (props.puzzle || props.index + 1 < props.total) emit('next')
  else emit('close')
}
</script>

<template>
  <section class="screen" :class="state === 'answer' ? view : { asking: true, wrong: state === 'wrong' }" aria-label="Find a safer move">
    <header>
      <button class="back" :aria-label="puzzle ? 'Back to your games' : 'Back to the game'" @click="$emit('close')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 5l-7 7 7 7" /></svg>
      </button>
      <span class="game">vs {{ opponent }} · Move {{ Math.floor(ply / 2) + 1 }}</span>
      <span class="count" role="img" :aria-label="`${puzzle ? 'Puzzle' : 'Blunder'} ${index + 1} of ${total}`">{{ index + 1 }}/{{ total }}</span>
    </header>

    <!-- Everything the app says, in one place, so the board never moves. -->
    <div class="say">
      <PieceArt v-if="art" :key="art.key" class="piece" :class="{ standing: state === 'answer' }" :san="art.san" />
      <div aria-live="polite">
        <template v-if="state === 'answer' && view === 'punishment'">
          <h1 class="big" role="img" :aria-label="`From ${percent(blunder.before)} to ${percent(blunder.after)}`">
            {{ percent(blunder.before) }}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17M13 5l7 7-7 7" /></svg><span class="drop" :style="{ '--from': Math.round(blunder.before), '--to': Math.round(blunder.after) }" />
          </h1>
          <p>Your win chance after {{ played.san }}. <template v-if="line.length">Your opponent plays {{ line[0].san }}.</template></p>
        </template>
        <template v-else-if="state === 'answer' && view === 'best'">
          <h1 class="big">{{ best!.san }}</h1>
          <p v-if="solved && guess!.uci !== best!.uci">Your {{ guess!.san }} is good too. The best move keeps your win chance at {{ percent(blunder.before) }}.</p>
          <p v-else>{{ solved ? 'The best move.' : 'The better move.' }} It keeps your win chance at {{ percent(blunder.before) }}.</p>
        </template>
        <h1 v-else-if="state === 'answer'" class="reason">{{ reason ?? (punishment.facts.join(' ') || 'There is no short reason for this one.') }}</h1>
        <template v-else-if="state === 'guess'">
          <h1>You played <span>{{ played.san }}</span>. Find a safer move.</h1>
          <p>You play {{ side === 'white' ? 'White' : 'Black' }}.</p>
        </template>
        <h1 v-else-if="state === 'promote'">Promote to:</h1>
        <h1 v-else-if="state === 'checking'">Checking {{ guess?.san }}...</h1>
        <h1 v-else-if="state === 'failed'" role="alert">Your move could not be checked.</h1>
        <template v-else-if="verdict">
          <h1>{{ guess?.san }} is not safe enough.</h1>
          <p>It leaves you a {{ percent(verdict.guess) }} win chance. The best move gives {{ percent(verdict.best) }}.</p>
        </template>
        <template v-else>
          <h1>You played {{ guess?.san }} in the game.</h1>
          <p>Look for something else.</p>
        </template>
        <p v-if="state === 'answer' && note && view === (best ? 'best' : 'why')">{{ note }}</p>
      </div>
      <ol v-if="state === 'answer' && view === 'punishment' && line.length" class="line" aria-label="What follows. Tap a move to see it on the board.">
        <li v-for="(m, i) in line" :key="i">
          <button :aria-current="i === step - 1 ? 'step' : undefined" @click="play(i)">{{ i === 0 || (ply + 1 + i) % 2 === 0 ? moveLabel(ply + 1 + i, m.san) : m.san }}</button>
        </li>
      </ol>
    </div>

    <ChessBoard
      interactive :fen="board.fen" :orientation="side" :last-move="board.lastMove" :check="board.check" :tone="board.tone"
      :dests="state === 'guess' ? dests : undefined" label="Chess board" @move="onMove"
    />

    <div v-if="state !== 'answer'" class="actions">
      <template v-if="state === 'promote'">
        <button v-for="[code, name] in [['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']]" :key="code" @click="submit(pending!.from + pending!.to + code)">{{ name }}</button>
      </template>
      <template v-else-if="state !== 'checking'">
        <button class="link" @click="finish(false)">Show the answer</button>
        <button v-if="state !== 'guess'" class="main" @click="retry">Try again</button>
      </template>
    </div>

    <template v-else>
      <!-- Hidden, not removed, so a question to the AI keeps running. -->
      <ExplainWhy v-show="view === 'why'" class="explain" :before="before" :played="played" :blunder="blunder" :reason="reason" :saved="explanation" @explained="$emit('explained', $event)" />
      <div class="actions">
        <button v-if="at" class="previous" aria-label="Previous step" @click="goTo(at - 1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <button class="main" @click="goNext">{{ nextLabel }}</button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.screen { --stage: var(--bg); display: flex; flex-direction: column; min-height: 100dvh; margin: 0 -1.25rem -1.25rem; background: var(--stage); transition: background-color .25s ease-out; }
/* The whole screen shows the state: black while thinking, black again with lime for the better move, pink for a wrong guess and the punishment, white for reading why. */
.asking { --stage: var(--ink); color: #fff; }
.wrong, .punishment { --stage: var(--pink); }
.punishment { color: #fff; }
.punishment :focus-visible { outline-color: #fff; }
.best { --stage: var(--ink); color: #fff; }
.best h1 { color: var(--lime); }
.best :focus-visible { outline-color: #fff; }
.asking :focus-visible { outline-color: #fff; }
header { position: relative; z-index: 1; display: flex; align-items: center; gap: .25rem; height: 3.5rem; padding: 0 1.25rem 0 .5rem; font-weight: 700; }
.back { flex: none; display: grid; place-items: center; width: 48px; padding: 0; border: 0; background: none; color: inherit; }
.back svg { width: 24px; fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
.game { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.count { flex: none; font-family: 'Source Code Pro', ui-monospace, monospace; }
/* Takes the free height, so the board and the buttons sit low, near the thumb. */
.say { position: relative; flex: 1; display: flex; flex-direction: column; justify-content: flex-end; min-height: 8.75rem; padding: 0 1.25rem 1rem; overflow: hidden; }
.say > div { position: relative; max-width: 15.5rem; }
h1 { padding: 0; font-size: 2rem; line-height: 1.05; text-wrap: balance; }
h1 span { color: var(--pink-on-ink); }
.big { display: flex; align-items: center; gap: .15em; font-size: 3.5rem; line-height: 1; white-space: nowrap; }
.big svg { width: .7em; fill: none; stroke: currentColor; stroke-width: 3.5; stroke-linecap: round; stroke-linejoin: round; }
.big span { color: inherit; }
.drop::after { --n: var(--to); counter-reset: n var(--n); content: counter(n) '%'; animation: drop .9s .25s cubic-bezier(.3, 0, .2, 1) backwards; }
@keyframes drop { from { --n: var(--from); } }
.say h1.reason { font: 700 1.25rem/1.35 'Instrument Sans', system-ui, sans-serif; letter-spacing: 0; text-wrap: pretty; }
.say > div:has(.reason) { max-width: none; }
.line { position: relative; display: flex; gap: .25rem; margin: .25rem -1.25rem -.5rem; padding: 0 .75rem; overflow-x: auto; scrollbar-width: none; list-style: none; }
.line button { min-height: 44px; padding: 0 .5rem; border: 0; background: none; color: inherit; font: 700 .9375rem 'Source Code Pro', ui-monospace, monospace; white-space: nowrap; }
.line button[aria-current] { background: #fff; color: var(--ink); }
.say p { margin: .5rem 0 0; font-size: 1.0625rem; }
/* Never taller than the room the header, the text and the buttons leave (17.5rem). In steps of 8 pixels, as the board library draws it. */
.board { flex: none; width: round(down, clamp(15rem, 100dvh - 17.5rem, 100%), 8px); margin: 0 auto; }
.wrong .board, .punishment .board, .why .board { --mark: rgb(217 0 89 / .45); }
/* The blundered piece, knocked over. */
.piece { position: absolute; right: -2rem; bottom: -1.25rem; width: 11.5rem; rotate: -68deg; fill: var(--pink); stroke: var(--stage); animation: topple .7s cubic-bezier(.3, 0, .2, 1); }
.wrong .piece, .punishment .piece { fill: var(--ink); }
.best .piece { fill: var(--lime); }
.piece.standing { right: -2.5rem; bottom: auto; top: -.5rem; rotate: 8deg; animation-name: arrive; }
@keyframes arrive { from { translate: 9rem -3rem; } }
@keyframes topple { from { rotate: 0deg; translate: 0 -1rem; } 70% { rotate: -74deg; } }
.actions { display: flex; align-items: center; justify-content: center; gap: .75rem; min-height: 5.25rem; padding: .625rem 1.25rem; }
.actions button { flex: 1 1 0; min-width: 0; padding: 0 .25rem; }
.actions .link { color: #fff; }
.actions .previous { flex: 0 0 60px; display: grid; place-items: center; min-height: 60px; border-color: currentColor; border-radius: 16px; background: none; color: inherit; }
.previous svg { width: 24px; fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
.explain { padding: 0 1.25rem; }
p { margin: 0 0 .6rem; }
@media (max-height: 700px) { h1 { font-size: 1.625rem; } .big { font-size: 2.125rem; } .say { padding-bottom: .625rem; } .say p { margin-top: .125rem; font-size: 1rem; } .say h1.reason { font-size: 1.0625rem; } .piece { width: 9.5rem; } }
@media (prefers-reduced-motion: reduce) { .piece, .drop::after { animation: none; } .screen { transition: none; } }
</style>
