<script lang="ts">
export type Message = { title: string; text?: string; button?: string; /** A problem. */ bad?: boolean; act?: () => unknown }
</script>
<script setup lang="ts">
/** The one message on Home. */
defineProps<{ message?: Message; busy: boolean }>()
</script>

<template>
  <!-- Always there, so a screen reader notices when the text changes. -->
  <div :role="message?.bad ? 'alert' : 'status'">
    <div v-if="message" class="message" :class="{ bad: message.bad }">
      <span><strong>{{ message.title }}</strong><small v-if="message.text">{{ message.text }}</small></span>
      <button v-if="message.button" :disabled="busy" @click="message.act?.()">{{ message.button }}</button>
    </div>
  </div>
</template>

<style scoped>
.message { display: flex; align-items: center; justify-content: space-between; gap: 1rem; min-height: 66px; margin-top: 1.25rem; padding: .625rem .625rem .625rem 1rem; border-bottom: var(--edge) solid var(--card-edge); border-radius: 16px; background: var(--card); }
strong, small { display: block; }
strong { font: 800 1.125rem/1.15 var(--display); letter-spacing: -.03em; text-wrap: balance; }
small { margin-top: .25rem; font-size: .875rem; font-weight: 500; line-height: 1.3; }
button { flex: none; min-height: 44px; border: 0; background: var(--text); color: var(--page); }
.bad { border-color: var(--blunder-edge); background: var(--blunder); color: var(--on-blunder); }
.bad button { background: var(--on-blunder); color: var(--light-piece); }
.bad :focus-visible { outline-color: currentColor; }
@media (min-width: 900px) { .message { margin-top: 1.5rem; } }
</style>

