<script setup lang="ts">
import { computed } from 'vue'
import { parsePgn } from '../domain/pgn'
import { inDays, type Puzzle } from '../domain/review'
import PieceArt from './PieceArt.vue'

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
  return { key: `${saved.id} ${ply}`, san: moves[ply].san, from: `vs ${saved.analysis!.side === 'white' ? black : white} · Move ${Math.floor(ply / 2) + 1}` }
}))
</script>

<template>
  <section class="end" :class="{ perfect }" aria-label="Your result">
    <div class="top">
      <PieceArt class="piece" :san="perfect ? 'Q' : 'e4'" />
      <h1><span class="score" :class="{ long: results.length > 9 }">{{ score }}<small> of </small>{{ results.length }}</span> solved on the first try</h1>
    </div>
    <ol v-if="results.length > 1" class="rank" :style="{ '--columns': Math.min(results.length, 10), '--total': results.length }" aria-label="Each puzzle">
      <li v-for="(r, i) in results" :key="i" :class="{ missed: !r.firstTry }" :style="{ '--i': i }">
        <PieceArt :san="r.san" />
        <span class="hidden">{{ r.san }}: {{ r.firstTry ? 'first try' : 'not on the first try' }}</span>
      </li>
    </ol>

    <div class="tomorrow">
      <template v-if="rows.length">
        <h2>{{ rows.length === 1 ? '1 puzzle comes' : `${rows.length} puzzles come` }} back tomorrow</h2>
        <ul>
          <li v-for="row in rows" :key="row.key"><b>{{ row.san }}</b><span>{{ row.from }}</span></li>
        </ul>
      </template>
      <template v-else>
        <h2>Nothing comes back tomorrow</h2>
        <p>{{ nextIn ? `The next puzzle comes ${inDays(nextIn)}.` : 'Review a blunder in one of your games to get a new puzzle.' }}</p>
      </template>
    </div>

    <div class="actions"><button class="main" @click="$emit('close')">Back to your games</button></div>
  </section>
</template>

<style scoped>
.end { display: flex; flex-direction: column; min-height: 100dvh; margin: 0 -1.25rem -1.25rem; }
.top { position: relative; display: flex; align-items: flex-end; min-height: 17rem; padding: 1.25rem; overflow: hidden; background: var(--work); color: var(--work-text); }
.perfect .top { background: var(--best); color: var(--on-best); }
h1 { position: relative; max-width: 15rem; padding: 0; font-size: 2rem; line-height: 1.05; text-wrap: balance; }
.score { display: block; width: max-content; margin: 0 0 .75rem -.04em; font-size: 6.5rem; line-height: .9; }
.score.long { font-size: 4.5rem; }
.score small { font-size: .4em; letter-spacing: -.02em; }
.piece { position: absolute; top: 1rem; right: -4rem; width: 16rem; rotate: 8deg; fill: var(--work-text); stroke: var(--work); animation: step 1s cubic-bezier(.4, 0, .2, 1); }
.perfect .piece { fill: var(--on-best); stroke: var(--best); }
/* One board square for each puzzle: standing if solved on the first try, fallen if not. */
.rank { display: grid; grid-template-columns: repeat(var(--columns), 1fr); gap: 2px; margin: 0; padding: 2px 0; background: var(--work); list-style: none; }
.rank li { display: grid; place-items: center; height: 3.25rem; overflow: hidden; background: var(--best); animation: show .3s calc(.2s + var(--i) * min(70ms, .8s / var(--total))) ease-out backwards; }
.rank li.missed { background: var(--blunder); }
.rank svg { width: min(2.5rem, 100%); fill: var(--on-best); stroke: var(--best); }
.rank .missed svg { stroke: var(--blunder); rotate: -68deg; }
.hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.tomorrow { flex: 1; padding: 1.5rem 1.25rem .5rem; }
h2 { margin: 0; }
.tomorrow p { margin: .5rem 0 0; font-size: 1.0625rem; }
.tomorrow ul { margin: .5rem 0 0; padding: 0; list-style: none; }
.tomorrow li { display: flex; align-items: center; gap: 1rem; min-height: 3rem; border-top: 1px solid var(--line); }
.tomorrow li:first-child { border: 0; }
b { flex: 0 0 4.5rem; color: var(--blunder-text); font-family: 'Source Code Pro', ui-monospace, monospace; }
.tomorrow li span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.actions { position: sticky; bottom: 0; padding: .625rem 1.25rem 1.125rem; background: var(--page); }
.actions .main { width: 100%; }
@keyframes step { from { translate: 0 5rem; } }
@keyframes show { from { transform: scaleY(0); } }
@media (max-height: 700px) { .top { min-height: 13rem; } .piece { width: 13rem; right: -3rem; } .score { font-size: 5rem; } h1 { font-size: 1.625rem; } }
@media (prefers-reduced-motion: reduce) { .piece, .rank li { animation: none; } }
</style>
