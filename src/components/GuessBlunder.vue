<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { winChance, type Blunder, type Color } from '../domain/analysis'
import type { Explanation } from '../domain/coach'
import { describePunishment, settleLine } from '../domain/fallback'
import { judgeGuess, type Verdict } from '../domain/guess'
import { pieceOf } from '../domain/library'
import type { MoveMade } from '../domain/log'
import { isPromotion, legalMoves, moveLabel, playMove, type Played } from '../domain/moves'
import type { Game } from '../domain/pgn'
import { explainBlunder } from '../domain/reasons'
import { createGuessChecker } from '../services/guessChecker'
import BigPiece from './BigPiece.vue'
import ChessBoard from './ChessBoard.vue'
import ExplainWhy from './ExplainWhy.vue'
import HoldButton from './HoldButton.vue'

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
const line = describePunishment(before, played.fen, props.blunder).moves
const bestLine = settleLine(before, props.blunder.bestLine).moves
const reason = explainBlunder(before, played.uci, props.blunder)
/** Without a proven reason there is no Why step, only the optional AI. */
const views = [best && 'best', 'punishment', reason && 'why'].filter(Boolean) as View[]
const opponent = props.side === 'white' ? props.game.black : props.game.white
const ai = ref<InstanceType<typeof ExplainWhy>>()
const percent = (n: number) => `${Math.round(n)}%`

// Gets the comparison ready while the user is thinking.
onMounted(() => { if (best) checker.evaluate([...history, best.uci]).catch(() => {}) })

/** The check searches the best move again, and a new search gives a slightly different number (69% instead of 67%).
 * So the screen always shows the saved number for the best move, and the guess at the distance the check measured. */
const guessChance = computed(() => Math.max(0, props.blunder.before - (verdict.value!.best - verdict.value!.guess)))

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
  <section class="board-screen" :class="state === 'answer' ? view : { wrong: state === 'wrong' }" aria-label="Find a safer move">
    <header>
      <button :aria-label="puzzle ? 'Back to your games' : 'Back to the game'" @click="$emit('close')">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 5l-7 7 7 7" /></svg>
      </button>
      <span class="name">vs {{ opponent }}</span>
      <span class="count" role="img" :aria-label="`${puzzle && !fresh ? 'Puzzle' : 'Blunder'} ${index + 1} of ${total}`">{{ index + 1 }}/{{ total }}</span>
    </header>

    <!-- Everything the app says, in one place, so the board never moves. -->
    <div class="say">
      <BigPiece v-if="art" :key="art.key" class="piece" :class="{ standing: state === 'answer' }" :kind="pieceOf(art.san)" />
      <div class="text" :class="{ wide: !art }" aria-live="polite">
        <h1 v-if="pending">Promote to:</h1>
        <template v-else-if="branch && trial">
          <h1 v-if="trial.state === 'checking'">Checking {{ trial.move.san }}...</h1>
          <h1 v-else-if="trial.state === 'failed'" role="alert">{{ trial.move.san }} could not be checked</h1>
          <h1 v-else-if="trial.state === 'over'">{{ trial.move.san.endsWith('#') ? 'Checkmate' : 'A draw. No moves left.' }}</h1>
          <template v-else>
            <h1 class="big">{{ trial.reply!.san }}</h1>
            <p>{{ trial.own ? "Your opponent's" : 'Your' }} best answer to {{ trial.move.san }}. Your win chance is {{ percent(trial.chance!) }}.</p>
          </template>
        </template>
        <template v-else-if="state === 'answer' && view === 'punishment'">
          <h1 class="big" role="img" :aria-label="`From ${percent(blunder.before)} to ${percent(blunder.after)}`">
            {{ percent(blunder.before) }}<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17M13 5l7 7-7 7" /></svg><span class="drop" :style="{ '--from': Math.round(blunder.before), '--to': Math.round(blunder.after) }" />
          </h1>
          <p>Your win chance after {{ played.san }}. <template v-if="line.length">Your opponent plays {{ line[0].san }}.</template></p>
        </template>
        <template v-else-if="state === 'answer' && view === 'best'">
          <h1 class="big">{{ best!.san }}</h1>
          <!-- With a note, the win chance waits for the next step, which shows it large. -->
          <p>{{ solved && guess!.uci !== best!.uci ? `Your ${guess!.san} is good too.` : solved ? 'The best move.' : 'The better move.' }} <template v-if="!note">{{ solved && guess!.uci !== best!.uci ? 'The best move' : 'It' }} keeps your win chance at {{ percent(blunder.before) }}.</template></p>
        </template>
        <h1 v-else-if="state === 'answer'" class="reason">{{ reason }}</h1>
        <template v-else-if="state === 'guess'">
          <h1>Find a safer move</h1>
          <p>You played <strong>{{ played.san }}</strong> on move {{ Math.floor(ply / 2) + 1 }}.</p>
        </template>
        <h1 v-else-if="state === 'checking'">Checking {{ guess?.san }}...</h1>
        <h1 v-else-if="state === 'failed'" role="alert">Your move could not be checked</h1>
        <template v-else-if="verdict">
          <h1>Not safe enough</h1>
          <p>{{ guess?.san }} leaves you a {{ percent(guessChance) }} win chance. The best move gives {{ percent(blunder.before) }}.</p>
        </template>
        <template v-else>
          <h1>Same move again</h1>
          <p>You played {{ guess?.san }} in the game. Look for something else.</p>
        </template>
        <p v-if="state === 'answer' && !branch && !pending && note && at === 0">{{ note }}</p>
        <p v-else-if="state === 'answer' && view !== 'why' && !branch && !pending">Move a piece to test an idea.</p>
      </div>
    </div>

    <ChessBoard
      interactive :fen="board.fen" :orientation="side" :last-move="board.lastMove" :check="board.check" :tone="board.tone"
      :ghost="state === 'guess' ? played : undefined"
      :dests="dests" label="Chess board" @move="onMove"
    />

    <div class="steps">
      <p v-if="state !== 'answer'">You play {{ side === 'white' ? 'White' : 'Black' }}.</p>
      <button v-else-if="view === 'why'" v-show="!demo" class="second ask" aria-haspopup="dialog" @click="ai!.open()">{{ ai?.asking ? 'Asking the AI...' : explanation ? "Read the AI's answer" : 'Ask the AI for more' }}</button>
      <template v-else-if="shownLine.length">
        <HoldButton class="second" aria-label="Previous move" :disabled="step === 0" @step="show(step - 1)"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></HoldButton>
        <ol ref="lineEl" class="line" aria-label="What follows. Tap a move to see it on the board.">
          <li v-for="(m, i) in shownLine" :key="i">
            <button :aria-current="i === step - 1 ? 'step' : undefined" @click="play(i)">{{ i === 0 || (firstPly + i) % 2 === 0 ? moveLabel(firstPly + i, m.san) : m.san }}</button>
          </li>
        </ol>
        <HoldButton class="second" aria-label="Next move" :disabled="step === shownLine.length" @step="play(step)"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></HoldButton>
      </template>
    </div>

    <div class="actions">
      <template v-if="pending">
        <button v-for="[code, name] in [['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']]" :key="code" class="second" @click="playByHand(pending.from + pending.to + code)">{{ name }}</button>
      </template>
      <button v-else-if="branch" class="main" @click="leaveBranch">Back to the expected moves</button>
      <template v-else-if="state === 'answer'">
        <button v-if="at" class="second" @click="goTo(at - 1)">{{ view === 'why' ? 'Back' : 'Best move' }}</button>
        <button v-if="view === 'punishment' && reason" class="second" @click="goTo(at + 1)">Why?</button>
        <!-- No proven reason: the button says who would answer. The demo has no AI, so there it is left out. -->
        <button v-else-if="view === 'punishment' && !demo" class="second" aria-haspopup="dialog" @click="ai!.open()">{{ ai?.asking ? 'Asking...' : explanation ? 'AI answer' : 'Ask AI' }}</button>
        <button class="main" @click="goNext">{{ nextLabel }}</button>
      </template>
      <template v-else-if="state !== 'checking'">
        <button class="second" @click="finish(false)">Show the answer</button>
        <button v-if="state !== 'guess'" class="main" @click="retry">Try again</button>
      </template>
    </div>

    <!-- Stays while closed, so a question to the AI keeps running. -->
    <ExplainWhy v-if="state === 'answer' && !demo" ref="ai" :before="before" :played="played" :blunder="blunder" :reason="reason" :saved="explanation" @explained="$emit('explained', $event)" />
  </section>
</template>

<style scoped>
/* The screen shows the state: dark while thinking, dark with gold for the better move, red for a wrong guess and the punishment, the page colour for reading why. */
.wrong, .punishment { --stage: var(--blunder); --soft: color-mix(in srgb, var(--work) 25%, var(--stage)); color: var(--on-blunder); }
.why { --stage: var(--page); color: var(--text); }
.best h1 { color: var(--best); }
.big { display: flex; align-items: center; gap: .12em; padding-top: .06em; font-size: clamp(3rem, 14.5vw, 3.75rem); white-space: nowrap; }
/* Two percentages need more room than one move. */
.big:has(.drop) { font-size: 2.8rem; }
.big .icon { flex: none; width: .7em; stroke-width: 3.5; }
.drop::after { --n: var(--to); counter-reset: n var(--n); content: counter(n) '%'; animation: drop .9s .25s cubic-bezier(.3, 0, .2, 1) backwards; }
@keyframes drop { from { --n: var(--from); } }
.reason { font-size: 1.5rem; line-height: 1.15; letter-spacing: -.03em; text-wrap: pretty; }
.steps p { margin: 0; }
strong { color: var(--blunder-light); }
.steps > .ask { flex: 1; }
.line { position: relative; flex: 1; min-width: 0; display: flex; gap: .25rem; margin: 0; padding: 0; overflow-x: auto; scrollbar-width: none; list-style: none; }
.line button { min-height: 44px; padding: 0 .5rem; border: 0; background: none; color: inherit; font: 700 .9375rem 'Source Code Pro', ui-monospace, monospace; white-space: nowrap; }
.line button[aria-current] { background: var(--second); color: var(--on-second); }
.wrong .board, .punishment .board, .why .board { --mark: var(--blunder-faint); }
.wrong .piece, .punishment .piece { color: var(--work); }
.best .piece { color: var(--best); }
@media (max-width: 899px) and (max-height: 700px) { .big, .big:has(.drop) { font-size: 2.25rem; } .reason { font-size: 1.25rem; } }
@media (min-width: 900px) {
  .big { font-size: min(5.25rem, 12vh, var(--side) / 5.2); }
  .big:has(.drop) { font-size: min(4rem, 10vh, var(--side) / 6.8); }
  .reason { font-size: min(2.25rem, 4.6vh); line-height: 1.1; }
  .steps:has(p) { justify-content: flex-start; }
  .steps p { font-size: 1.125rem; }
}
@media (prefers-reduced-motion: reduce) { .drop::after { animation: none; } }
</style>
