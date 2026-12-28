<script setup lang="ts">
import { computed, ref } from 'vue'
import { guiltyPiece, reviewStatus, sideOf, type PieceName, type SavedGame } from '../domain/library'
import { dayNumber } from '../domain/review'
import BigPiece from './BigPiece.vue'

/** Cards shaped like the main button. The piece moved in the worst blunder sticks out: tilted while there is something to review. */
const props = defineProps<{
  games: SavedGame[]
  username: string
  /** From dayNumber. */
  today: number
  demo?: boolean
  /** Getting new games. */
  busy?: boolean
  /** Read out by screen readers, unlike the progress of checking, which changes all the time. */
  news?: string
  progress?: string
}>()
defineEmits<{ open: [game: SavedGame]; sync: [] }>()

const PAGE = 12
const limit = ref(matchMedia('(min-width: 900px)').matches ? PAGE : 6)

function outcome(game: SavedGame, side?: 'white' | 'black') {
  if (game.result === '1/2-1/2') return 'Draw'
  if (!side) return game.result
  return (game.result === '1-0') === (side === 'white') ? 'Won' : 'Lost'
}

function dayName(time?: number) {
  if (!time) return props.demo ? '' : 'No date'
  const date = new Date(time)
  const ago = props.today - dayNumber(date)
  if (ago === 0 || ago === 1) return ago ? 'Yesterday' : 'Today'
  const thisYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: thisYear ? undefined : 'numeric' })
}

/** Reading a game is slow on a phone, and the list is made again after every checked game. */
const pieces = new Map<string, PieceName | undefined>()
function pieceOf(game: SavedGame) {
  if (!game.analysis?.blunders.length) return
  const key = game.id + game.analysis.blunders.map((b) => `${b.ply}:${b.drop}`)
  if (!pieces.has(key)) pieces.set(key, guiltyPiece(game))
  return pieces.get(key)
}

const rows = computed(() => props.games.slice(0, limit.value).map((game) => {
  const side = sideOf(game, props.username)
  return {
    game,
    title: side ? (side === 'white' ? game.black : game.white) : `${game.white} vs ${game.black}`,
    details: [outcome(game, side), dayName(game.playedAt)].filter(Boolean).join(', '),
    status: reviewStatus(game),
    piece: pieceOf(game),
  }
}))
</script>

<template>
  <section aria-labelledby="games-title">
    <header>
      <h2 id="games-title">{{ demo ? 'Demo games' : 'Your games' }}</h2>
      <button v-if="!demo" class="get" :disabled="busy" @click="$emit('sync')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14" /></svg>Get new</button>
    </header>
    <p v-if="!demo" class="news"><span role="status">{{ news }}</span><template v-if="!news">{{ progress }}</template></p>
    <ul>
      <li v-for="{ game, title, details, status, piece } in rows" :key="game.id">
        <button class="card" :class="[status.kind, { bare: !piece }]" @click="$emit('open', game)">
          <span v-if="piece" class="out"><BigPiece :kind="piece" :class="{ up: status.kind === 'reviewed', short: piece === 'pawn' }" /></span>
          <strong>{{ title }}</strong>
          <small>{{ details }} <b><svg v-if="status.kind === 'reviewed' || status.kind === 'clean'" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5.5 5.5L20 7" /></svg>{{ status.text }}</b></small>
        </button>
      </li>
    </ul>
    <button v-if="games.length > limit" class="more" @click="limit += PAGE">Show older games</button>
  </section>
</template>

<style scoped>
section { padding-bottom: 1.5rem; }
ul { margin: 0; padding: 0; list-style: none; }
li { margin-top: 2.25rem; }
li:first-child { margin-top: 2.75rem; }
header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding-top: 1.25rem; }
h2 { margin: 0; font-size: 1.75rem; }
.get, .more { border: 0; border-radius: 14px; background: var(--tint); }
.get { display: flex; align-items: center; gap: .5rem; padding: 0 1rem 0 .75rem; }
.get svg { width: 22px; fill: none; stroke: currentColor; stroke-width: 2.25; stroke-linecap: round; stroke-linejoin: round; }
.more { width: 100%; min-height: 56px; margin-top: 1.25rem; }
/* In the space beside the first piece, so nothing moves when it appears. */
.news { height: 1.5rem; max-width: 68%; margin: .5rem 0 -2rem; line-height: 1.5rem; white-space: nowrap; font-size: .9375rem; color: var(--muted); font-variant-numeric: tabular-nums; }

.card { --cut: var(--card); --high: 28px; --wide: 80px; position: relative; display: flex; flex-direction: column; align-items: flex-start; width: 100%; justify-content: center; min-height: 66px; padding: .5rem 6rem .5rem 1rem; border: 0; border-bottom: var(--edge) solid var(--card-edge); border-radius: 16px; background: var(--card); text-align: left; transition: transform 140ms cubic-bezier(.23, 1, .32, 1); }
.card:active { transform: var(--press); }
.bare { padding-right: 1rem; }
strong { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow-wrap: anywhere; font: 800 1.25rem/1.1 var(--display); letter-spacing: -.03em; }
small { display: flex; flex-wrap: wrap; column-gap: .75rem; margin-top: .1875rem; font-size: .875rem; font-weight: 500; }
/* Cut off by the bottom of the card, free above it. */
.out { position: absolute; top: calc(-1.8 * var(--high)); right: 0; bottom: 0; width: 6.5rem; overflow: hidden; border-radius: 0 0 10px; pointer-events: none; color: var(--text); }
.out svg { position: absolute; bottom: -9px; right: 4px; width: var(--wide); rotate: -10deg; transform-origin: 50% 60%; }
.out .short { width: calc(var(--wide) * 1.2); right: -10px; }
.out .up { rotate: 0deg; }

/* Left to review: bold and red. Nothing left: quiet, with a tick. */
b { color: var(--todo); font-weight: 700; }
.reviewed b, .clean b { display: flex; align-items: center; gap: .25rem; color: var(--quiet); font-weight: 500; }
b svg { width: 14px; fill: none; stroke: currentColor; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
.unchecked b { color: var(--quiet); font-weight: 500; }
@media (hover: hover) {
  .out svg { transition: translate 180ms cubic-bezier(.23, 1, .32, 1); }
  .card:hover .out svg { translate: 0 -7px; }
}
@media (prefers-reduced-motion: reduce) { .out svg { transition: none; } }
@media (min-width: 900px) {
  section { padding-block: .5rem 2.5rem; }
  ul { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr)); align-items: end; column-gap: 1.25rem; }
  h2 { font-size: 2.25rem; }
  li, li:first-child { margin-top: 2.5rem; }
}
</style>

