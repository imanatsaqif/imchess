<script setup lang="ts">
import { shallowRef } from 'vue'
import type { Game } from './domain/pgn'
import PasteGame from './components/PasteGame.vue'
import GameViewer from './components/GameViewer.vue'

const game = shallowRef<Game>()
</script>

<template>
  <main>
    <h1>imChess</h1>
    <GameViewer v-if="game" :game="game" @close="game = undefined" />
    <PasteGame v-else @open="game = $event" />
  </main>
</template>
