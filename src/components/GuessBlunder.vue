<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import type { Blunder, Color } from '../domain/analysis'
import { aiPrompt, describePunishment } from '../domain/fallback'
import { judgeGuess, type Verdict } from '../domain/guess'
import { isPromotion, legalMoves, moveLabel, playMove, type Played } from '../domain/moves'
import type { Game } from '../domain/pgn'
import { explainBlunder } from '../domain/reasons'
import { createGuessChecker } from '../services/guessChecker'
import ChessBoard from './ChessBoard.vue'

const props = defineProps<{ game: Game; side: Color; blunder: Blunder; position: string; hasNext: boolean }>()
const emit = defineEmits<{ reviewed: [solved: boolean]; next: []; close: [] }>()

type State = 'guess' | 'promote' | 'checking' | 'wrong' | 'failed' | 'answer'
const state = ref<State>('guess')
const guess = shallowRef<Played>()
const pending = shallowRef<{ from: string; to: string }>()
const verdict = shallowRef<Verdict>()
const solved = ref(false)
const view = ref<'best' | 'punishment'>('best')
/** Moves of the punishment already shown on the board. */
const step = ref(0)
const copied = ref('')

const checker = createGuessChecker()
let alive = true
onBeforeUnmount(() => { alive = false; checker.stop() })

const { ply } = props.blunder
const played = props.game.moves[ply]
const before = props.game.moves[ply - 1]?.fen ?? props.game.startFen
const history = props.game.moves.slice(0, ply).map((m) => m.uci)
const dests = legalMoves(before)
const best = props.blunder.best ? playMove(before, props.blunder.best) : undefined
const punishment = describePunishment(before, played.fen, props.blunder)
const line = punishment.moves
const reason = explainBlunder(before, played.uci, props.blunder)
const percent = (n: number) => `${Math.round(n)}%`

// Gets the comparison ready while the user is thinking.
onMounted(() => { if (best) checker.evaluate([...history, best.uci]).catch(() => {}) })

const board = computed(() => {
  if (state.value === 'answer') {
    if (view.value === 'best' && best) return { fen: before, arrow: { from: best.from, to: best.to, color: 'green' as const } }
    if (view.value === 'punishment') {
      const shown = line[step.value - 1] ?? played
      const next = line[step.value]
      return {
        fen: shown.fen, lastMove: [shown.from, shown.to], check: shown.check,
        // Red for the opponent's moves, green for the owner's.
        arrow: next && { from: next.from, to: next.to, color: step.value % 2 ? ('green' as const) : ('red' as const) },
      }
    }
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
  if (move.uci === played.uci) { state.value = 'wrong'; return }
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
    else state.value = 'wrong'
  } catch {
    if (alive) state.value = 'failed'
  }
}

function retry() {
  guess.value = undefined
  state.value = 'guess'
}

function finish(success: boolean) {
  solved.value = success
  view.value = 'best'
  step.value = 0
  state.value = 'answer'
  emit('reviewed', success)
}
function showPunishment() {
  view.value = 'punishment'
  step.value = 0
}

async function copyForAi() {
  try {
    await navigator.clipboard.writeText(aiPrompt(before, played, props.blunder, reason))
    copied.value = 'Copied. Paste it into an AI chat. Its answer can be wrong, so check the moves here.'
  } catch {
    copied.value = 'Copying did not work in this browser.'
  }
}
</script>

<template>
  <section aria-label="Find a safer move">
    <p class="top"><span>{{ position }}</span> <span>You play {{ side === 'white' ? 'White' : 'Black' }}</span></p>
    <ChessBoard
      interactive :fen="board.fen" :orientation="side" :last-move="board.lastMove" :check="board.check" :arrow="board.arrow"
      :dests="state === 'guess' ? dests : undefined" label="Chess board" @move="onMove"
    />

    <div class="panel" aria-live="polite">
      <template v-if="state === 'guess'">
        <p>In the game you played <strong>{{ moveLabel(ply, played.san) }}</strong>. Find a safer move on the board.</p>
        <button @click="finish(false)">Show the answer</button>
      </template>

      <template v-else-if="state === 'promote'">
        <p>Promote to:</p>
        <div class="row">
          <button v-for="[code, name] in [['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']]" :key="code" @click="submit(pending!.from + pending!.to + code)">{{ name }}</button>
        </div>
      </template>

      <p v-else-if="state === 'checking'">Checking <strong>{{ guess?.san }}</strong>...</p>

      <template v-else-if="state === 'wrong'">
        <p v-if="verdict"><strong>{{ guess?.san }}</strong> is not safe enough. It leaves you a {{ percent(verdict.guess) }} win chance. The best move gives {{ percent(verdict.best) }}.</p>
        <p v-else><strong>{{ guess?.san }}</strong> is the move you played in the game. Look for something else.</p>
        <div class="row">
          <button class="main" @click="retry">Try again</button>
          <button @click="finish(false)">Show the answer</button>
        </div>
      </template>

      <template v-else-if="state === 'failed'">
        <p role="alert">Your move could not be checked.</p>
        <div class="row">
          <button class="main" @click="retry">Try again</button>
          <button @click="finish(false)">Show the answer</button>
        </div>
      </template>

      <template v-else>
        <p v-if="solved && guess?.uci === best?.uci" class="good"><strong>{{ guess?.san }}</strong> is the best move.</p>
        <p v-else-if="solved" class="good"><strong>{{ guess?.san }}</strong> is a good move too.</p>
        <p v-if="reason" class="reason">{{ reason }}</p>
        <p v-else-if="punishment.facts.length" class="reason">The app has no proven reason for this one. {{ punishment.facts.join(' ') }}</p>
        <p v-if="best">Best move: <strong>{{ moveLabel(ply, best.san) }}</strong></p>
        <p>
          You played <strong>{{ moveLabel(ply, played.san) }}</strong>. Your win chance fell from {{ percent(blunder.before) }} to {{ percent(blunder.after) }}.
        </p>
        <div class="row">
          <button v-if="best" :aria-pressed="view === 'best'" @click="view = 'best'">Best move</button>
          <button v-if="line.length" :aria-pressed="view === 'punishment'" @click="showPunishment">Punishment</button>
        </div>
        <div v-if="view === 'punishment'" class="steps">
          <button aria-label="Previous move of the punishment" :disabled="step === 0" @click="step--">&lt;</button>
          <ol aria-label="Punishment">
            <li v-for="(m, i) in line" :key="i" :class="{ shown: i < step }" :aria-current="i === step - 1 ? 'step' : undefined">{{ i === 0 || (ply + 1 + i) % 2 === 0 ? moveLabel(ply + 1 + i, m.san) : m.san }}</li>
          </ol>
          <button aria-label="Next move of the punishment" :disabled="step === line.length" @click="step++">&gt;</button>
        </div>
        <button v-if="hasNext" class="main wide" @click="$emit('next')">Next blunder</button>
        <button class="wide copy" @click="copyForAi">Copy for AI</button>
        <p v-if="copied" class="hint" role="status">{{ copied }}</p>
      </template>
    </div>

    <button class="wide" @click="$emit('close')">Back to the game</button>
  </section>
</template>

<style scoped>
.top { display: flex; justify-content: space-between; margin: .25rem 0; color: var(--muted); }
.panel { min-height: 9rem; margin: .75rem 0; }
p { margin: 0 0 .6rem; }
.good { color: #2f6b34; }
.reason { padding: .6rem .75rem; border-left: 4px solid var(--accent); border-radius: 4px; background: var(--card); }
.row { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: .5rem; }
.row button { flex: 1 1 auto; }
.wide { width: 100%; }
.copy { margin-top: .5rem; }
.hint { margin-top: .5rem; color: var(--muted); font-size: .9rem; }
.steps { display: grid; grid-template-columns: 3.5rem 1fr 3.5rem; align-items: center; gap: .5rem; margin-bottom: .5rem; }
.steps button { padding: 0; }
.steps ol { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 .6rem; margin: 0; padding: 0; list-style: none; color: var(--muted); }
.steps .shown { color: var(--ink); }
.steps [aria-current] { font-weight: 700; }
button[aria-pressed='true'] { background: #ecd9c3; font-weight: 600; }
</style>
