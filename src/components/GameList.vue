<script setup lang="ts">
import { computed, ref } from 'vue'
import { reviewStatus, sideOf, timeLabel, type SavedGame } from '../domain/library'

const PAGE = 20
const props = defineProps<{ games: SavedGame[]; username: string; demo?: boolean }>()
defineEmits<{ open: [game: SavedGame] }>()

const limit = ref(PAGE)

function outcome(game: SavedGame, side?: 'white' | 'black') {
  if (game.result === '1/2-1/2') return 'Draw'
  if (!side) return game.result
  return (game.result === '1-0') === (side === 'white') ? 'Won' : 'Lost'
}

const rows = computed(() => props.games.slice(0, limit.value).map((game) => {
  const side = sideOf(game, props.username)
  const date = game.playedAt && new Date(game.playedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  return {
    game,
    title: side ? `vs ${side === 'white' ? game.black : game.white}` : `${game.white} vs ${game.black}`,
    details: [outcome(game, side), timeLabel(game.timeControl), date || (props.demo ? '' : 'No date')].filter(Boolean).join(' · '),
    status: reviewStatus(game),
  }
}))
</script>

<template>
  <section aria-labelledby="games-title">
    <h2 id="games-title">{{ demo ? 'Demo games' : 'Your games' }}</h2>
    <p v-if="!games.length" class="empty">No games yet. Get them with your username, or paste one. They are saved only on this device.</p>
    <ul v-else>
      <li v-for="row in rows" :key="row.game.id">
        <button @click="$emit('open', row.game)">
          <span><strong>{{ row.title }}</strong><small>{{ row.details }}</small></span>
          <span class="tag" :class="row.status.kind">{{ row.status.text }}</span>
        </button>
      </li>
    </ul>
    <button v-if="games.length > limit" class="more" @click="limit += PAGE">Show more</button>
  </section>
</template>

<style scoped>
section { margin: 1.5rem 0 0; }
h2 { margin: 0 0 .5rem; }
.empty { margin: 0; color: var(--muted); }
ul { margin: 0; padding: 0; list-style: none; }
li + li { border-top: 2px solid var(--line); }
li button { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: .75rem; min-height: 64px; padding: .5rem 0; border: 0; border-radius: 0; background: none; font-weight: 500; text-align: left; }
strong, small { display: block; overflow-wrap: anywhere; }
strong { font-size: 1.0625rem; }
small { color: var(--muted); font-size: .875rem; }
.tag { flex: none; padding: .375rem .75rem; border-radius: 99px; background: var(--tint); font-size: .875rem; font-weight: 700; }
.open { background: var(--pink); color: #fff; }
.clean { background: var(--lime); }
.unchecked { padding-right: 0; background: none; color: var(--muted); }
.more { width: 100%; margin-top: .75rem; }
</style>
