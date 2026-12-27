<script setup lang="ts">
import { computed, ref, shallowReactive } from 'vue'
import type { Explanation } from '../domain/coach'
import type { SavedAnalysis, SavedGame } from '../domain/library'
import type { MoveMade } from '../domain/log'
import { parsePgn } from '../domain/pgn'
import { dayNumber, inDays, INTERVALS, isLearned, recordPuzzle, recordReview, type Puzzle } from '../domain/review'
import GuessBlunder from './GuessBlunder.vue'
import type { Result } from './SessionEnd.vue'

const props = defineProps<{ puzzles: Puzzle[]; /** Blunders seen for the first time, not puzzles that came back. */ fresh?: boolean }>()
const emit = defineEmits<{ save: [saved: SavedGame, analysis: SavedAnalysis]; tried: [gameId: string, move: MoveMade]; finish: [results: Result[]]; close: [] }>()

const index = ref(0)
const note = ref('')
const results: Result[] = []
/** Newest analysis by game, because one game can hold several of these puzzles.
 * Shallow, because IndexedDB cannot store Vue's deep proxies. */
const latest = shallowReactive(new Map(props.puzzles.map((p) => [p.saved.id, p.saved.analysis!])))

const current = computed(() => {
  const { saved, blunder } = props.puzzles[index.value]
  const parsed = parsePgn(saved.pgn)
  return parsed.ok ? { saved, blunder, game: parsed.game, analysis: latest.get(saved.id)! } : undefined
})

function keep(analysis: SavedAnalysis) {
  const { saved } = props.puzzles[index.value]
  latest.set(saved.id, analysis)
  emit('save', saved, analysis)
}

function review(solved: boolean, firstTry: boolean) {
  const { analysis, game, blunder: { ply } } = current.value!
  results.push({ san: game.moves[ply].san, firstTry })
  const today = dayNumber(new Date())
  if (props.fresh) {
    keep(recordReview(analysis, ply, solved, firstTry, today))
    note.value = firstTry ? 'Solved on the first try, so it does not come back.' : 'It comes back tomorrow as a puzzle.'
    return
  }
  // The review first, so a puzzle without a schedule is not moved twice.
  const next = recordPuzzle({ ...recordReview(analysis, ply, solved, firstTry, today), puzzles: analysis.puzzles }, ply, firstTry, today)
  keep(next)
  const schedule = next.puzzles![ply]
  if (isLearned(schedule)) note.value = 'Solved again after 3 weeks. This puzzle is done.'
  else if (firstTry) note.value = `Solved on the first try. It comes back ${inDays(INTERVALS[schedule.step])}.`
  else note.value = `${solved ? 'Solved, but not on the first try.' : 'Not solved yet.'} It comes back tomorrow.`
}

function keepExplanation(explanation: Explanation) {
  const { analysis, blunder } = current.value!
  keep({ ...analysis, explanations: { ...analysis.explanations, [blunder.ply]: explanation } })
}

function next() {
  if (index.value + 1 === props.puzzles.length) { if (props.fresh) emit('close'); else emit('finish', results); return }
  index.value++
  note.value = ''
  window.scrollTo(0, 0)
}
</script>

<template>
  <GuessBlunder
    v-if="current" :key="index" puzzle :fresh="fresh"
    :game="current.game" :side="current.analysis.side" :blunder="current.blunder"
    :index="index" :total="puzzles.length"
    :explanation="current.analysis.explanations?.[current.blunder.ply]" :note="note"
    @reviewed="review" @explained="keepExplanation" @tried="$emit('tried', current.saved.id, $event)" @next="next" @close="$emit('close')"
  />
</template>
