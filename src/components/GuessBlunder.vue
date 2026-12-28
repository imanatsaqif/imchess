<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { winChance, type Blunder, type Color } from '../domain/analysis'
import type { Explanation } from '../domain/coach'
import { describePunishment, settleLine } from '../domain/fallback'
import { judgeGuess, type Verdict } from '../domain/guess'
import type { MoveMade } from '../domain/log'
import { isPromotion, legalMoves, moveLabel, playMove, type Played } from '../domain/moves'
import type { Game } from '../domain/pgn'
import { explainBlunder } from '../domain/reasons'
import { createGuessChecker } from '../services/guessChecker'
import ChessBoard from './ChessBoard.vue'
import ExplainWhy from './ExplainWhy.vue'
import HoldButton from './HoldButton.vue'
import PieceArt from './PieceArt.vue'

const props = defineProps<{ game: Game; side: Color; blunder: Blunder; index: number; total: number; explanation?: Explanation; puzzle?: boolean; /** Part of a round, but seen for the first time. */ fresh?: boolean; demo?: boolean; note?: string; hasNextGame?: boolean }>()
const emit = defineEmits<{ reviewed: [solved: boolean, firstTry: boolean]; explained: [explanation: Explanation]; tried: [move: MoveMade]; next: []; nextGame: []; close: [] }>()

type State = 'guess' | 'checking' | 'wrong' | 'failed' | 'answer'
const state = ref<State>('guess')
const guess = shallowRef<Played>()
/** A promotion waiting for its piece. */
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
type Step = Played & { tried?: boolean }
/** The owner's own moves and the engine's replies, in place of the expected line. */
const branch = shallowRef<Step[]>()
/** The last move tried in the branch, and what the engine made of it. */
type Trial = { state: 'checking' | 'answered' | 'over' | 'failed'; move: Played; own: boolean; reply?: Played; chance?: number }
const trial = shallowRef<Trial>()

const checker = createGuessChecker()
let alive = true
let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => { alive = false; checker.stop(); clearTimeout(timer) })

const { ply } = props.blunder
const played = props.game.moves[ply]
const before = props.game.moves[ply - 1]?.fen ?? props.game.startFen
const history = props.game.moves.slice(0, ply).map((m) => m.uci)
const best = props.blunder.best ? playMove(before, props.blunder.best) : undefined
const views: View[] = best ? ['best', 'punishment', 'why'] : ['punishment', 'why']
const line = describePunishment(before, played.fen, props.blunder).moves
const bestLine = settleLine(before, props.blunder.bestLine).moves
const reason = explainBlunder(before, played.uci, props.blunder)
const opponent = props.side === 'white' ? props.game.black : props.game.white
const percent = (n: number) => `${Math.round(n)}%`

// Gets the comparison ready while the user is thinking.
onMounted(() => { if (best) checker.evaluate([...history, best.uci]).catch(() => {}) })

/** The large piece beside the text. Its key restarts the motion when the subject changes. */
const art = computed(() => {
  if (state.value === 'wrong') return { key: guess.value!.uci, san: guess.value!.san }
  if (state.value !== 'answer') return { key: 'played', san: played.san }
  if (branch.value) {
    const { san } = trial.value!.reply ?? trial.value!.move
    return { key: `${branch.value.length}${san}`, san }
  }
  if (view.value === 'best') return { key: 'best', san: best!.san }
  if (view.value === 'punishment' && line.length) return { key: 'reply', san: line[0].san }
  return undefined
})

const expected = computed(() => (view.value === 'best' ? bestLine : line))
const shownLine = computed<Step[]>(() => branch.value ?? expected.value)
/** The ply of the first move in the line. */
const firstPly = computed(() => (view.value === 'best' ? ply : ply + 1))
const isOwn = (index: number) => (firstPly.value + index) % 2 === ply % 2

function toneOf(index: number) {
  if (shownLine.value[index].tried) return 'plain'
  if (isOwn(index)) return 'best'
  // Replies to the best move are no danger, so they are not pink.
  return view.value === 'best' && !branch.value ? 'plain' : 'threat'
}

const board = computed(() => {
  if (state.value === 'answer') {
    const start = view.value === 'best' ? { fen: before } : played
    const shown = shownLine.value[step.value - 1]
    if (!shown) return 'from' in start ? { fen: start.fen, lastMove: [start.from, start.to], check: start.check } : start
    return { fen: shown.fen, lastMove: [shown.from, shown.to], check: shown.check, tone: toneOf(step.value - 1) } as const
  }
  if (guess.value && state.value !== 'guess') {
    return { fen: guess.value.fen, lastMove: [guess.value.from, guess.value.to], check: guess.value.check }
  }
  const last = props.game.moves[ply - 1]
  return { fen: before, lastMove: last && [last.from, last.to], check: last?.check }
})

const dests = computed(() => {
  if (pending.value) return undefined
  const canTry = state.value === 'answer' && view.value !== 'why' && !(branch.value && trial.value?.state === 'checking')
  return state.value === 'guess' || canTry ? legalMoves(board.value.fen) : undefined
})

function onMove(from: string, to: string) {
  clearTimeout(timer)
  if (isPromotion(board.value.fen, from, to)) pending.value = { from, to }
  else playByHand(from + to)
}

function playByHand(uci: string) {
  pending.value = undefined
  if (state.value === 'answer') tryMove(uci)
  else submit(uci)
}

/** Plays the owner's own idea, for either side, and lets the engine answer it. */
async function tryMove(uci: string) {
  const from = step.value
  const { fen } = board.value
  const move = playMove(fen, uci)
  if (!move) return
  const moves: Step[] = [...shownLine.value.slice(0, from), { ...move, tried: true }]
  const follows = (other: Step[]) => moves.every((m, i) => m.uci === other[i]?.uci)
  if (follows(expected.value)) branch.value = undefined
  if (follows(shownLine.value)) { show(from + 1); return }

  branch.value = moves
  show(moves.length)
  const own = isOwn(from)
  if (!legalMoves(move.fen).size) {
    trial.value = { state: 'over', move, own }
    const chance = !move.san.endsWith('#') ? 50 : own ? 100 : 0
    emit('tried', { kind: 'test', ply, fen, uci: move.uci, chance, own })
    return
  }
  trial.value = { state: 'checking', move, own }
  const root = view.value === 'best' ? history : [...history, played.uci]
  const found = await checker.evaluate([...root, ...moves.map((m) => m.uci)]).catch(() => undefined)
  if (!alive || branch.value !== moves) return
  const reply = found?.best ? playMove(move.fen, found.best) : undefined
  if (!found || !reply) { trial.value = { state: 'failed', move, own }; return }
  // The score is for the side that replies.
  const replyChance = winChance(found.score)
  const chance = own ? 100 - replyChance : replyChance
  trial.value = { state: 'answered', move, own, reply, chance }
  emit('tried', { kind: 'test', ply, fen, uci: move.uci, chance, own, reply: reply.uci })
  branch.value = [...moves, reply]
  if (step.value === moves.length) play(moves.length)
}

/** Back to the expected line, at the position where the owner left it. */
function leaveBranch() {
  const left = branch.value!.findIndex((m, i) => m.uci !== expected.value[i]?.uci)
  branch.value = undefined
  show(left)
}

async function submit(uci: string) {
  const move = playMove(before, uci)
  if (!move) return
  guess.value = move
  verdict.value = undefined
  const { before: bestChance, after } = props.blunder
  if (move.uci === played.uci) { logGuess(false, bestChance, after); reject(); return }
  if (move.uci === best?.uci) { logGuess(true, bestChance, bestChance); finish(true); return }
  if (!best) { state.value = 'failed'; return }
  state.value = 'checking'
  try {
    const [afterBest, afterGuess] = await Promise.all([
      checker.evaluate([...history, best.uci]),
      checker.evaluate([...history, move.uci]),
    ])
    if (!alive) return
    verdict.value = judgeGuess(afterBest, afterGuess)
    logGuess(verdict.value.passed, verdict.value.best, verdict.value.guess)
    if (verdict.value.passed) finish(true)
    else reject()
  } catch {
    if (alive) state.value = 'failed'
  }
}

function logGuess(passed: boolean, best: number, chance: number) {
  emit('tried', { kind: 'guess', ply, fen: before, uci: guess.value!.uci, chance, passed, best })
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
  branch.value = undefined
  show(0)
  if (view.value === 'best' || line.length) play(0, 700)
  window.scrollTo(0, 0)
}

function show(moves: number) {
  clearTimeout(timer)
  pending.value = undefined
  step.value = moves
}

/** Shows the position before a move, then lets the piece play it. */
function play(move: number, wait = step.value === move ? 0 : 350) {
  show(move)
  timer = setTimeout(() => { step.value = move + 1 }, wait)
}

const lineEl = ref<HTMLElement>()
watch([step, shownLine], async () => {
  await nextTick()
  // Scroll only the move line, never the page.
  const list = lineEl.value
  const item = list?.querySelector<HTMLElement>('[aria-current]')
  if (list) list.scrollLeft = item ? item.offsetLeft + (item.offsetWidth - list.clientWidth) / 2 : 0
})

const nextLabel = computed(() => {
  if (view.value === 'best') return 'See what went wrong'
  if (props.index + 1 < props.total) return props.puzzle && !props.fresh ? 'Next puzzle' : 'Next blunder'
  if (props.fresh) return 'Back to your games'
  if (props.puzzle) return 'See your result'
  return props.hasNextGame ? 'Next game' : 'Back to the game'
})

/** Why is optional, so the main button never leads there. */
function goNext() {
  if (view.value === 'best') goTo(at.value + 1)
  else if (props.puzzle || props.index + 1 < props.total) emit('next')
  else if (props.hasNextGame) emit('nextGame')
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
      <span class="count" role="img" :aria-label="`${puzzle && !fresh ? 'Puzzle' : 'Blunder'} ${index + 1} of ${total}`">{{ index + 1 }}/{{ total }}</span>
    </header>

    <!-- Everything the app says, in one place, so the board never moves. -->
    <div class="say">
      <PieceArt v-if="art" :key="art.key" class="piece" :class="{ standing: state === 'answer' }" :san="art.san" />
      <div aria-live="polite">
        <h1 v-if="pending">Promote to:</h1>
        <template v-else-if="branch && trial">
          <h1 v-if="trial.state === 'checking'">Checking {{ trial.move.san }}...</h1>
          <h1 v-else-if="trial.state === 'failed'" role="alert">{{ trial.move.san }} could not be checked.</h1>
          <h1 v-else-if="trial.state === 'over'">{{ trial.move.san.endsWith('#') ? 'Checkmate.' : 'A draw. No moves left.' }}</h1>
          <template v-else>
            <h1 class="big">{{ trial.reply!.san }}</h1>
            <p>{{ trial.own ? "Your opponent's" : 'Your' }} best answer to {{ trial.move.san }}. Your win chance is {{ percent(trial.chance!) }}.</p>
          </template>
        </template>
        <template v-else-if="state === 'answer' && view === 'punishment'">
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
        <h1 v-else-if="state === 'answer'" class="reason">{{ reason ?? 'There is no short reason for this one.' }}</h1>
        <template v-else-if="state === 'guess'">
          <h1>You played <span>{{ played.san }}</span>. Find a safer move.</h1>
        </template>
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
        <p v-if="state === 'answer' && !branch && !pending && note && view === (best ? 'best' : 'why')">{{ note }}</p>
      </div>
      <p v-if="state === 'answer' && view !== 'why' && !branch && !pending && !(note && view === 'best')">Move a piece to test an idea.</p>
    </div>

    <ChessBoard
      interactive :fen="board.fen" :orientation="side" :last-move="board.lastMove" :check="board.check" :tone="board.tone"
      :ghost="state === 'guess' ? played : undefined"
      :dests="dests" label="Chess board" @move="onMove"
    />

    <!-- Always there until the why step, so the board stays in place. -->
    <div v-if="state !== 'answer' || view !== 'why'" class="steps">
      <p v-if="state !== 'answer'">You play {{ side === 'white' ? 'White' : 'Black' }}.</p>
      <template v-else-if="shownLine.length">
        <HoldButton aria-label="Previous move" :disabled="step === 0" @step="show(step - 1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></HoldButton>
        <ol ref="lineEl" class="line" aria-label="What follows. Tap a move to see it on the board.">
          <li v-for="(m, i) in shownLine" :key="i">
            <button :aria-current="i === step - 1 ? 'step' : undefined" @click="play(i)">{{ i === 0 || (firstPly + i) % 2 === 0 ? moveLabel(firstPly + i, m.san) : m.san }}</button>
          </li>
        </ol>
        <HoldButton aria-label="Next move" :disabled="step === shownLine.length" @step="play(step)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></HoldButton>
      </template>
    </div>

    <!-- Hidden, not removed, so a question to the AI keeps running. -->
    <ExplainWhy v-if="state === 'answer' && !demo" v-show="view === 'why'" class="explain" :before="before" :played="played" :blunder="blunder" :reason="reason" :saved="explanation" @explained="$emit('explained', $event)" />

    <div class="actions">
      <template v-if="pending">
        <button v-for="[code, name] in [['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']]" :key="code" @click="playByHand(pending.from + pending.to + code)">{{ name }}</button>
      </template>
      <button v-else-if="branch" class="main" @click="leaveBranch">Back to the expected moves</button>
      <template v-else-if="state === 'answer'">
        <button v-if="at" class="quiet" @click="goTo(at - 1)">{{ view === 'why' ? 'Back' : 'Best move' }}</button>
        <!-- The demo has no AI, so without a proven reason there is nothing to open. -->
        <button v-if="view === 'punishment' && (reason || !demo)" class="quiet" @click="goTo(at + 1)">Why?</button>
        <button class="main" @click="goNext">{{ nextLabel }}</button>
      </template>
      <template v-else-if="state !== 'checking'">
        <button class="quiet" @click="finish(false)">Show the answer</button>
        <button v-if="state !== 'guess'" class="main" @click="retry">Try again</button>
      </template>
    </div>
  </section>
</template>

<style scoped>
.screen { --stage: var(--page); display: flex; flex-direction: column; min-height: 100dvh; margin: 0 -1.25rem -1.25rem; background: var(--stage); transition: background-color .25s ease-out; }
/* The whole screen shows the state: dark while thinking, dark again with gold for the better move, red for a wrong guess and the punishment, the page colour for reading why. */
.asking { --stage: var(--work); color: var(--work-text); }
.wrong, .punishment { --stage: var(--blunder); color: var(--on-blunder); }
.punishment :focus-visible { outline-color: currentColor; }
.best { --stage: var(--work); color: var(--work-text); }
.best h1 { color: var(--best); }
.best :focus-visible { outline-color: currentColor; }
.asking :focus-visible { outline-color: currentColor; }
header { position: relative; z-index: 1; display: flex; align-items: center; gap: .25rem; height: 3.5rem; padding: 0 1.25rem 0 .5rem; font-weight: 700; }
.back { flex: none; display: grid; place-items: center; width: 48px; padding: 0; border: 0; background: none; color: inherit; }
.back svg { width: 24px; fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
.game { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.count { flex: none; font-family: 'Source Code Pro', ui-monospace, monospace; }
/* Takes the free height, so the board and the buttons sit low, near the thumb. */
.say { position: relative; flex: 1; display: flex; flex-direction: column; justify-content: flex-end; min-height: 7rem; padding: 0 1.25rem 1rem; overflow: hidden; }
.say > div { position: relative; max-width: 15.5rem; }
h1 { padding: 0; font-size: 2rem; line-height: 1.05; text-wrap: balance; }
h1 span { color: var(--blunder-light); }
.big { display: flex; align-items: center; gap: .15em; font-size: 3.5rem; line-height: 1; white-space: nowrap; }
/* Two percentages need more room than one move. */
.big:has(.drop) { font-size: 3rem; }
.big svg { flex: none; width: .7em; fill: none; stroke: currentColor; stroke-width: 3.5; stroke-linecap: round; stroke-linejoin: round; }
.big span { color: inherit; }
.drop::after { --n: var(--to); counter-reset: n var(--n); content: counter(n) '%'; animation: drop .9s .25s cubic-bezier(.3, 0, .2, 1) backwards; }
@keyframes drop { from { --n: var(--from); } }
.say h1.reason { font: 700 1.25rem/1.35 'Instrument Sans', system-ui, sans-serif; letter-spacing: 0; text-wrap: pretty; }
.say > div:has(.reason) { max-width: none; }
.steps { display: flex; align-items: center; justify-content: center; gap: .5rem; height: 3.75rem; padding: .375rem 1.25rem 0; }
.steps p { margin: 0; }
.steps > button { flex: none; display: grid; place-items: center; width: 72px; height: 100%; padding: 0; border-color: currentColor; background: none; color: inherit; }
.steps svg { width: 24px; fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
.line { position: relative; flex: 1; min-width: 0; display: flex; gap: .25rem; margin: 0; padding: 0; overflow-x: auto; scrollbar-width: none; list-style: none; }
.line button { min-height: 44px; padding: 0 .5rem; border: 0; background: none; color: inherit; font: 700 .9375rem 'Source Code Pro', ui-monospace, monospace; white-space: nowrap; }
.line button[aria-current] { background: var(--second); color: var(--on-second); }
.say p { margin: .5rem 0 0; font-size: 1.0625rem; }
/* Never taller than the room the header, the text and the buttons leave (19rem). In steps of 8 pixels, as the board library draws it. */
.board { flex: none; width: round(down, clamp(15rem, 100dvh - 19rem, 100%), 8px); margin: 0 auto; }
.wrong .board, .punishment .board, .why .board { --mark: var(--blunder-faint); }
/* The blundered piece, knocked over. */
.piece { position: absolute; right: -2rem; bottom: -1.25rem; width: 11.5rem; rotate: -68deg; fill: var(--blunder); stroke: var(--stage); animation: topple .7s cubic-bezier(.3, 0, .2, 1); }
.wrong .piece, .punishment .piece { fill: var(--work); }
.best .piece { fill: var(--best); }
.piece.standing { right: -2.5rem; bottom: auto; top: -.5rem; rotate: 8deg; animation: arrive .7s cubic-bezier(.3, .3, .2, 1); }
@keyframes arrive { from { translate: 5rem -2rem; } }
@keyframes topple { from { rotate: 0deg; translate: 0 -1rem; } 70% { rotate: -74deg; } }
.actions { display: flex; align-items: center; justify-content: center; gap: .75rem; min-height: 5.25rem; padding: .625rem 1.25rem; }
.actions button { flex: 1 1 0; min-width: 0; padding: 0 .25rem; }
.actions .quiet { min-height: 60px; border-color: currentColor; border-radius: 16px; background: none; color: inherit; }
/* Beside the way forward, the other choices take only the room they need. */
.actions .quiet:has(~ .main) { flex: 0 0 auto; padding: 0 .5rem; }
.actions:has(.quiet ~ .main) { gap: .5rem; }
.explain { padding: 0 1.25rem; }
p { margin: 0 0 .6rem; }
@media (max-height: 700px) { .board { width: round(down, clamp(15rem, 100dvh - 19.25rem, 100%), 8px); } header { height: 2.75rem; } .steps { height: 3.375rem; } .actions { min-height: 4.875rem; padding-block: .5rem; } h1 { font-size: 1.625rem; } .big, .big:has(.drop) { font-size: 2.125rem; } .say { padding-bottom: .625rem; } .say p { margin-top: .125rem; font-size: 1rem; } .say h1.reason { font-size: 1.0625rem; } .piece { width: 9.5rem; } }
@media (prefers-reduced-motion: reduce) { .piece, .drop::after { animation: none; } .screen { transition: none; } }
</style>
