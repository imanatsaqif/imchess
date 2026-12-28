<script lang="ts">
export type MenuView = 'items' | 'paste' | 'name'
</script>
<script setup lang="ts">
import { nextTick, ref } from 'vue'
import type { Game } from '../domain/pgn'
import { mode, setMode, type Mode } from '../services/mode'
import BigPiece from './BigPiece.vue'
import NameForm from './NameForm.vue'
import PasteGame from './PasteGame.vue'

/** The panel behind "...": colours, and everything that is not needed every day. */
defineProps<{ username: string; sync: string; checking: boolean; checkState: string; busy: boolean; nameError: string }>()
const emit = defineEmits<{ paste: [pgn: string, game: Game]; name: [name: string]; editName: []; openSync: []; check: [on: boolean]; demo: [] }>()

const MODES: [Mode, string][] = [['auto', 'Like my device'], ['light', 'Light'], ['dark', 'Dark']]
const dialog = ref<HTMLDialogElement>()
const view = ref<MenuView>('items')

async function show(next: MenuView) {
  view.value = next
  await nextTick()
  dialog.value!.querySelector<HTMLElement>({ items: '.item', paste: 'textarea', name: 'input' }[next])!.focus()
}
// The browser gives the focus back, and closes it with Escape and the back button.
function open(first: MenuView = 'items') {
  view.value = first
  emit('editName')
  dialog.value!.showModal()
  if (first !== 'items') show(first)
}
const close = () => dialog.value!.close()
defineExpose({ open, close, isOpen: () => dialog.value!.open })

/** Leaves the panel first, because Home hides it together with itself. */
function leave(go: () => void) {
  close()
  go()
}
</script>

<template>
  <dialog ref="dialog" aria-label="Menu" @click.self="close">
    <button class="x" aria-label="Close" @click="close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg></button>
    <div v-show="view === 'items'">
      <div class="modes" role="group" aria-label="Colours">
        <button v-for="[value, name] in MODES" :key="value" :class="[value, { on: mode === value }]" :aria-pressed="mode === value" @click="setMode(value)">
          <span class="pawns"><BigPiece kind="pawn" /><BigPiece v-if="value === 'auto'" kind="pawn" class="half" /></span>{{ name }}
        </button>
      </div>
      <div class="items">
        <button class="item" @click="show('paste')"><strong>Paste a game</strong></button>
        <button class="item" @click="leave(() => emit('openSync'))"><strong>Sync</strong><small>{{ sync }}</small></button>
        <button class="item" role="switch" :aria-checked="checking" @click="emit('check', !checking)"><strong>Checking</strong><small>{{ checkState }}</small></button>
        <button class="item" @click="show('name')"><strong>Your name</strong><small>{{ username || 'Not set' }}</small></button>
        <button class="item" @click="leave(() => emit('demo'))"><strong>Demo</strong></button>
      </div>
    </div>
    <button v-if="view !== 'items'" class="back" @click="show('items')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 5l-7 7 7 7" /></svg>Menu</button>
    <!-- Hidden, not removed, so a pasted text is not lost. -->
    <div v-show="view === 'paste'">
      <PasteGame @open="(pgn, game) => leave(() => emit('paste', pgn, game))" />
      <p class="hint">A game you just played can take hours to appear on Chess.com. You can paste it here instead.</p>
    </div>
    <NameForm v-if="view === 'name'" class="name" :username="username" :busy="busy" :error="nameError" @submit="emit('name', $event)" @edit="emit('editName')" />
  </dialog>
</template>

<style scoped>
dialog { position: fixed; inset: auto 0 0; width: 100%; max-width: 32rem; max-height: 100%; margin: 0 auto; padding: 1.25rem 1.25rem 1.5rem; border: 0; border-radius: 28px 28px 0 0; overflow: auto; background: var(--page); color: var(--text); overscroll-behavior: contain; }
dialog::backdrop { background: var(--shade); }
.x, .back, .modes button, .item { border: 0; background: none; color: inherit; text-align: left; }
.back { display: flex; align-items: center; gap: .75rem; margin: -.625rem 0 1rem -.25rem; padding: 0; }
.back svg { stroke-linejoin: round; }
/* The name form has the colours of the top of Home; here it lies on the page. */
.name { --home: var(--page); --home-text: var(--text); }
.hint { margin: 1rem 0 0; color: var(--muted); font-size: .9375rem; }
.x { position: absolute; z-index: 2; top: .625rem; right: .75rem; display: grid; place-items: center; width: 48px; padding: 0; }
.x svg, .back svg { width: 26px; fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; }
strong, small { display: block; }
strong { font-family: var(--display); font-weight: 800; letter-spacing: -.035em; line-height: 1; }
small { font-size: .9375rem; font-weight: 500; }

/* Sheet: three pawns to choose the colours, and thin cards like the games. */
.modes { display: grid; grid-template-columns: repeat(3, 1fr); gap: .5rem; margin: 2.5rem 0 1rem; }
.modes button { align-self: start; padding: 0 0 .5rem; text-align: center; white-space: nowrap; letter-spacing: -.01em; font-size: .875rem; font-weight: 500; }
.modes .on { font-weight: 700; }
.pawns { position: relative; display: block; height: 92px; margin-bottom: .375rem; border-radius: 16px; overflow: visible; background: var(--light-home); color: var(--light-piece); }
.dark .pawns { background: var(--dark-home); color: var(--dark-piece); }
.auto .pawns { background: linear-gradient(90deg, var(--light-home) 50%, var(--dark-home) 0); }
.pawns svg { position: absolute; left: 50%; bottom: 0; width: 68px; margin-left: -34px; transform-origin: 50% 100%; transition: transform 260ms cubic-bezier(.34, 1.4, .64, 1); clip-path: inset(0 0 3% 0); translate: 0 3px; }
.on .pawns svg { transform: scale(1.42); }
.pawns .half { color: var(--dark-piece); }
.items { display: grid; gap: .625rem; }
.item { display: flex; align-items: center; justify-content: space-between; gap: 1rem; min-height: 60px; padding: 0 1rem; border-bottom: var(--edge) solid var(--card-edge); border-radius: 16px; background: var(--card); }
strong { font-size: 1.25rem; }
.item small { color: var(--quiet); font-size: .875rem; text-align: right; }

/* A computer: inside the left side. The games stay visible. */
@media (min-width: 900px) {
  dialog { right: auto; width: var(--side); max-width: none; margin: 0; }
  dialog::backdrop { background: linear-gradient(90deg, var(--shade) var(--side), transparent 0); }
}

/* Opening. Short, and nothing waits for it. */
dialog[open] { animation: up 320ms cubic-bezier(.32, .72, 0, 1); }
@keyframes up { from { translate: 0 100%; } }
@keyframes fade { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { dialog[open] { animation: fade 160ms; } .pawns svg { transition: none; } }
</style>

