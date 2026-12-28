<script setup lang="ts">
import { computed, nextTick, shallowRef } from 'vue'
import { DEMO_PLAYER, demoGames } from '../demo/games'
import { sideOf, type SavedAnalysis, type SavedGame } from '../domain/library'
import { parsePgn, type Game } from '../domain/pgn'
import { dayNumber, nextToReview } from '../domain/review'
import GameList from './GameList.vue'
import GameViewer from './GameViewer.vue'
import PieceArt from './PieceArt.vue'

// Kept in memory only. Never import storage here: the demo must not touch anyone's saved games.
defineEmits<{ close: [] }>()

const games = shallowRef(demoGames())
const current = shallowRef<{ saved: SavedGame; game: Game; review?: boolean }>()
const nextGame = computed(() => current.value && nextToReview(games.value, current.value.saved.id, DEMO_PLAYER))

function open(saved: SavedGame, review = false) {
  const parsed = parsePgn(saved.pgn)
  if (parsed.ok) current.value = { saved, game: parsed.game, review }
  window.scrollTo(0, 0)
}

function keep(id: string, analysis: SavedAnalysis) {
  games.value = games.value.map((g) => (g.id === id ? { ...g, analysis } : g))
}

async function close() {
  current.value = undefined
  await nextTick()
  window.scrollTo(0, 0)
}
</script>

<template>
  <GameViewer
    v-if="current" :key="current.saved.id" demo
    :game="current.game" :owner="sideOf(current.saved, DEMO_PLAYER)" :saved="current.saved.analysis"
    :review="current.review" :has-next="!!nextGame" @next-game="open(nextGame!, true)"
    @save="keep(current.saved.id, $event)" @close="close"
  />
  <template v-else>
    <section class="hero" aria-label="Demo">
      <PieceArt san="N" class="knight" />
      <button class="back" @click="$emit('close')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 5l-7 7 7 7" /></svg>Leave the demo
      </button>
      <h1>Find the better move</h1>
      <p>These are real games by the person who built this app, already checked for blunders. Pick one and play their side. Nothing you do here is saved.</p>
    </section>
    <GameList demo :today="dayNumber(new Date())" :games="games" :username="DEMO_PLAYER" @open="open($event)" />
  </template>
</template>

<style scoped>
.hero { position: relative; margin: 0 -1.25rem; padding: 0 1.25rem 1.5rem; overflow: hidden; background: var(--work); color: var(--work-text); }
.hero > :not(.knight) { position: relative; }
.hero :focus-visible { outline-color: var(--work-text); }
.back { display: flex; align-items: center; gap: .75rem; height: 3.5rem; margin-left: -.25rem; padding: 0; border: 0; background: none; color: inherit; }
svg { width: 24px; fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
h1 { max-width: 12rem; margin-top: 2rem; padding: 0; font-size: 3rem; }
p { max-width: 24rem; margin: 1rem 0 0; font-size: 1.0625rem; text-wrap: pretty; }
.knight { position: absolute; top: 1rem; right: -4rem; width: 12.5rem; rotate: 8deg; fill: var(--best); stroke: var(--work); pointer-events: none; animation: jump 1.6s .2s both; }
/* A knight's move: two up, a short stop, one across. */
@keyframes jump { 0%, 10% { translate: 4rem 10rem; animation-timing-function: ease-in-out; } 55%, 65% { translate: 4rem 0; animation-timing-function: ease-in-out; } 100% { translate: 0; } }
@media (prefers-reduced-motion: reduce) { .knight { animation: none; } }
</style>
