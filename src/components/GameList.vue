<script setup lang="ts">
import { computed, ref } from 'vue'
import { sideOf, timeLabel, type SavedGame } from '../domain/library'

const PAGE = 20
const props = defineProps<{ games: SavedGame[]; username: string }>()
defineEmits<{ open: [game: SavedGame] }>()

const limit = ref(PAGE)

function outcome(game: SavedGame, side?: 'white' | 'black') {
  if (game.result === '1/2-1/2') return 'Draw'
  if (!side) return game.result
  return (game.result === '1-0') === (side === 'white') ? 'Won' : 'Lost'
}

function progress({ analysis }: SavedGame) {
  if (!analysis) return 'Not checked'
  const total = analysis.blunders.length
  if (!total) return 'No blunders'
  const seen = Object.keys(analysis.reviewed).length
  return `${total} ${total === 1 ? 'blunder' : 'blunders'}${seen ? `, ${seen} reviewed` : ''}`
}

const rows = computed(() => props.games.slice(0, limit.value).map((game) => {
  const side = sideOf(game, props.username)
  const date = game.playedAt && new Date(game.playedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  return {
    game,
    title: side ? `vs ${side === 'white' ? game.black : game.white}` : `${game.white} vs ${game.black}`,
    outcome: outcome(game, side),
    details: [date || 'No date', timeLabel(game.timeControl)].filter(Boolean).join(' · '),
    progress: progress(game),
  }
}))
</script>

<template>
  <section aria-labelledby="games-title">
    <h2 id="games-title">Your games</h2>
    <p v-if="!games.length" class="empty">No games yet. Get them with your username, or paste one. They are saved only on this device.</p>
    <ul v-else>
      <li v-for="row in rows" :key="row.game.id">
        <button @click="$emit('open', row.game)">
          <strong>{{ row.title }}</strong><span>{{ row.outcome }}</span>
          <small>{{ row.details }}</small><small>{{ row.progress }}</small>
        </button>
      </li>
    </ul>
    <button v-if="games.length > limit" class="more" @click="limit += PAGE">Show more</button>
  </section>
</template>

<style scoped>
section { margin: 1rem 0; }
h2 { margin: 0 0 .5rem; font-size: 1.15rem; }
.empty { margin: 0; color: var(--muted); }
ul { display: grid; gap: .4rem; margin: 0; padding: 0; list-style: none; }
li button { width: 100%; display: grid; grid-template-columns: 1fr auto; gap: 0 1rem; padding: .5rem .75rem; border-color: var(--line); color: inherit; text-align: left; }
strong { overflow-wrap: anywhere; }
small { color: var(--muted); font-size: .9rem; }
li button > :nth-child(even) { text-align: right; }
.more { width: 100%; margin-top: .5rem; }
</style>
