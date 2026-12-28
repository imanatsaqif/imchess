<script setup lang="ts">
import { computed } from 'vue'
import { parsePgn } from '../domain/pgn'
import { pieceOf } from '../domain/library'
import { inDays, type Puzzle } from '../domain/review'
import BigPiece from './BigPiece.vue'
import PageTop from './PageTop.vue'

/** results: the puzzles just done, in order. tomorrow: every puzzle due by then. nextIn: days until the next one after that. */
export type Result = { san: string; firstTry: boolean }
const props = defineProps<{ results: Result[]; tomorrow: Puzzle[]; nextIn?: number }>()
defineEmits<{ close: [] }>()

const score = computed(() => props.results.filter((r) => r.firstTry).length)
const perfect = computed(() => score.value === props.results.length)

// The played move only: the best move would give the puzzle away.
const rows = computed(() => props.tomorrow.flatMap(({ saved, blunder: { ply } }) => {
  const parsed = parsePgn(saved.pgn)
  if (!parsed.ok) return []
  const { white, black, moves } = parsed.game
  return { key: `${saved.id} ${ply}`, san: moves[ply].san, from: `vs ${saved.analysis!.side === 'white' ? black : white}, move ${Math.floor(ply / 2) + 1}` }
}))
</script>

<template>
  <section class="sides" aria-label="Your result">
    <PageTop class="top">
      <template #title><span class="score" :class="{ long: results.length > 9 }">{{ score }}<small> of </small>{{ results.length }}</span> solved on the first try</template>
      <!-- The pawn that becomes the queen on Home. -->
      <BigPiece :kind="perfect ? 'queen' : 'pawn'" class="piece" />
    </PageTop>
    <div class="rest">
      <ol v-if="results.length > 1" class="rank" :style="{ '--columns': Math.min(results.length, 10), '--total': results.length }" aria-label="Each puzzle">
        <li v-for="(r, i) in results" :key="i" :class="{ missed: !r.firstTry }" :style="{ '--i': i }">
          <BigPiece :kind="pieceOf(r.san)" />
          <span class="hidden">{{ r.san }}: {{ r.firstTry ? 'first try' : 'not on the first try' }}</span>
        </li>
      </ol>

      <template v-if="rows.length">
        <h2>{{ rows.length === 1 ? '1 puzzle comes' : `${rows.length} puzzles come` }} back tomorrow</h2>
        <ul>
          <li v-for="row in rows" :key="row.key" class="thin"><strong>{{ row.san }}</strong><small>{{ row.from }}</small></li>
        </ul>
      </template>
      <template v-else>
        <h2>Nothing comes back tomorrow</h2>
        <p>{{ nextIn ? `The next puzzle comes ${inDays(nextIn)}.` : 'Review a blunder in one of your games to get a new puzzle.' }}</p>
      </template>

      <div class="actions"><button class="main" @click="$emit('close')">Back to your games</button></div>
    </div>
  </section>
</template>

<style scoped>
.top { min-height: 16.5rem; }
.top :deep(h1) { font-size: 2rem; }
.score { display: block; width: max-content; margin: .06em 0 .12em -.03em; font-size: clamp(5.75rem, 27vw, 6.5rem); line-height: .8; }
.score.long { font-size: clamp(4rem, 19vw, 4.75rem); }
.score small { font-size: .4em; letter-spacing: -.02em; }
.piece { right: calc(-3.5rem - clamp(0px, (390px - 100vw) * .7, 50px)); width: 12rem; rotate: -10deg; color: var(--best); animation: arrive .7s cubic-bezier(.23, 1, .32, 1); }
.rest { display: flex; flex-direction: column; min-height: calc(100dvh - 17.75rem); }
/* One board square for each puzzle: standing if solved on the first try, fallen if not. */
.rank { display: grid; grid-template-columns: repeat(var(--columns), 1fr); gap: 2px; margin: 0 -1.25rem; padding: 2px 0; background: var(--work); list-style: none; }
.rank li { display: grid; justify-items: center; align-items: end; height: 3.25rem; overflow: hidden; background: var(--best); color: var(--on-best); --cut: var(--best); animation: show .3s calc(.2s + var(--i) * min(70ms, .8s / var(--total))) ease-out backwards; }
.rank li.missed { --cut: var(--blunder); background: var(--blunder); color: var(--on-blunder); }
.rank svg { width: min(2.25rem, 100%); margin-bottom: -6px; }
.rank .missed svg { place-self: center; margin: 0; width: min(2rem, 90%); rotate: -68deg; }
.hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
h2 { margin: 1.5rem 0 0; font-size: 1.75rem; text-wrap: balance; }
p { margin: .5rem 0 0; font-size: 1.0625rem; }
ul { display: grid; gap: .625rem; margin: 1rem 0 0; padding: 0; list-style: none; }
/* Flat, because these cannot be opened: the move is a puzzle for tomorrow. */
.thin { border-bottom: 0; }
.thin small { min-width: 0; text-align: right; overflow-wrap: anywhere; }
.actions { position: sticky; bottom: 0; margin: auto 0 -1.25rem; padding: 1rem 0 1.125rem; background: var(--page); }
.main { width: 100%; }
@keyframes show { from { transform: scaleY(0); } }
@media (max-width: 899px) and (max-height: 700px) { .top { min-height: 14.5rem; } .rest { min-height: calc(100dvh - 15.75rem); } }
@media (min-width: 900px) {
  .top :deep(h1) { font-size: min(4rem, 8vh); }
  .score { font-size: min(9rem, 17vh); }
  .score.long { font-size: min(6.5rem, 13vh); }
  .piece { right: -3rem; width: min(26rem, 46vh); }
  .rest { justify-content: center; width: 100%; max-width: 40rem; min-height: 100vh; padding: 2.5rem; }
  .rank { margin: 0 0 1rem; padding: 0; border-radius: 16px; overflow: hidden; background: none; }
  .rank li { height: 5rem; }
  .rank svg { width: min(3.25rem, 100%); }
  h2 { font-size: 2.25rem; }
  .actions { margin: 0; padding-top: 1.5rem; }
}
@media (prefers-reduced-motion: reduce) { .piece, .rank li { animation: none; } }
</style>
