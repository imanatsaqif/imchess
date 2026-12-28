<script setup lang="ts">
import { computed, nextTick, shallowRef } from 'vue'
import { DEMO_PLAYER, demoGames } from '../demo/games'
import { sideOf, type SavedAnalysis, type SavedGame } from '../domain/library'
import { parsePgn, type Game } from '../domain/pgn'
import { dayNumber, nextToReview } from '../domain/review'
import BigPiece from './BigPiece.vue'
import GameList from './GameList.vue'
import GameViewer from './GameViewer.vue'
import PageTop from './PageTop.vue'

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
  <section v-else class="sides" aria-label="Demo">
    <PageTop title="Find the better move" back="Leave the demo" @back="$emit('close')"><BigPiece kind="knight" class="knight" /></PageTop>
    <div class="rest">
      <p>These are real games by the person who built this app, already checked for blunders. Pick one and play their side. Nothing you do here is saved.</p>
      <GameList demo :today="dayNumber(new Date())" :games="games" :username="DEMO_PLAYER" @open="open($event)" />
    </div>
  </section>
</template>

<style scoped>
.knight { right: -1.5rem; width: 12rem; rotate: -10deg; color: var(--best); animation: jump 1.1s .15s both; }
p { margin: 1.25rem 0 0; font-size: 1.0625rem; text-wrap: pretty; }
/* A knight's move: two up, a short stop, one across. */
@keyframes jump { 0% { translate: 4rem 12rem; animation-timing-function: cubic-bezier(.23, 1, .32, 1); } 55%, 62% { translate: 4rem 0; animation-timing-function: cubic-bezier(.77, 0, .175, 1); } 100% { translate: 0; } }
@media (prefers-reduced-motion: reduce) { .knight { animation: none; } }
@media (min-width: 900px) {
  .knight { right: -3rem; width: min(30rem, 54vh); }
  .rest { width: 100%; max-width: 64rem; padding: 2.5rem 2.5rem 0; }
  p { max-width: 38rem; margin: 0 0 1rem; }
}
</style>
