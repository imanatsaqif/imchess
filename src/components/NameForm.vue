<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'

const props = defineProps<{ username: string; busy: boolean; error: string }>()
const emit = defineEmits<{ submit: [name: string]; /** The owner changed the name, so the old error no longer fits. */ edit: [] }>()

const name = ref(props.username)
const missing = ref(false)
const field = ref<HTMLInputElement>()
watch(() => props.username, (value) => { name.value = value })
// Not while busy: the field cannot take the focus then.
watch(() => props.error, async (error) => { if (error) { await nextTick(); field.value?.focus() } })

function submit() {
  missing.value = !name.value.trim()
  if (missing.value) field.value!.focus()
  else emit('submit', name.value.trim())
}
</script>

<template>
  <form @submit.prevent="submit">
    <label for="username">Your Chess.com name</label>
    <div class="cut">
      <input
        id="username" ref="field" v-model="name" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="go" :disabled="busy"
        :aria-invalid="missing || !!error" aria-describedby="username-error" @input="missing = false; emit('edit')"
      >
      <p id="username-error" role="alert">{{ missing ? 'Type your name first.' : error }}</p>
      <button class="main" :disabled="busy">{{ busy ? 'Getting your games...' : 'Get my games' }}</button>
    </div>
  </form>
</template>

<style scoped>
form { flex: 1; display: grid; min-width: 0; }
label { justify-self: start; margin-bottom: .75rem; font-size: 1.0625rem; font-weight: 700; line-height: 1.2; }
/* Cuts the field and the button out of the piece behind them. The label stands beside it. */
.cut { display: grid; border-radius: 16px; background: var(--home); box-shadow: 0 0 0 5px var(--home); }
input { width: 100%; min-width: 0; min-height: 56px; margin-bottom: .625rem; padding: 0 1rem; border: 2px solid var(--home-text); border-radius: 16px; background: var(--second); color: var(--on-second); caret-color: currentColor; font: 700 1.125rem 'Instrument Sans', system-ui, sans-serif; }
p { max-width: none; margin: -.125rem 0 .625rem; padding: .5rem .75rem; border-radius: 10px; background: var(--blunder); color: var(--on-blunder); font-size: .9375rem; }
p:empty { display: none; }
</style>

