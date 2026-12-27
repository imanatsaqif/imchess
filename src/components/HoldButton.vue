<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'

/** A button that steps once per tap, and keeps stepping while it is held. */
const emit = defineEmits<{ step: [] }>()

const el = ref<HTMLButtonElement>()
let timer: ReturnType<typeof setTimeout> | undefined
let held = false

function repeat() {
  // The parent disables the button at the end of the line.
  if (el.value?.disabled) return
  held = true
  emit('step')
  timer = setTimeout(repeat, 300)
}

function press(e: PointerEvent) {
  if (e.button) return
  held = false
  timer = setTimeout(repeat, 450)
  for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, release)
}

function release() {
  clearTimeout(timer)
  for (const type of ['pointerup', 'pointercancel', 'blur']) window.removeEventListener(type, release)
  // After the click that ends a hold, so the next keyboard press counts.
  setTimeout(() => { held = false })
}

function click() {
  if (!held) emit('step')
}
onBeforeUnmount(release)
</script>

<template>
  <button ref="el" @pointerdown="press" @click="click" @contextmenu.prevent><slot /></button>
</template>

<style scoped>
button { touch-action: manipulation; user-select: none; -webkit-user-select: none; }
</style>
