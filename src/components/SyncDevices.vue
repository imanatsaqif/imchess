<script setup lang="ts">
import { encode } from 'uqr'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { checkKey, DeviceError, forgetAccess, keepAccess, loadAccess, REPO, syncDevice, type Access, type DeviceProblem } from '../services/github'
import ScanCode from './ScanCode.vue'

const props = defineProps<{ username: string }>()
const emit = defineEmits<{ /** Something arrived from the other device. */ synced: [username: string] }>()

const access = shallowRef(loadAccess())
const open = ref(false)
const view = ref<'menu' | 'key' | 'scan' | 'confirm' | 'code'>('menu')
const pasted = ref('')
/** Read from a code, and not trusted until the owner knows the account. */
const scanned = shallowRef<Access>()
const connecting = ref(false)
const busy = ref(false)
const status = ref('')
const problem = ref<DeviceProblem>()
const canScan = ref(false)
/** Asked for while another sync was running. */
let again = false

const problems: Record<DeviceProblem, string> = {
  offline: 'No connection to GitHub. Your reviews are safe here and will sync later.',
  'not-a-key': 'This is not a fine-grained GitHub key. It should start with github_pat_.',
  'bad-key': 'GitHub refused the key. It may have expired. Your reviews are safe here; make a new key to sync again.',
  'no-repo': `This key finds no repository named ${REPO}. Create it, or let the key use it.`,
  public: `Nothing was synced: ${REPO} is public, and your games contain real names. Make it private on GitHub.`,
  'read-only': 'The key is not allowed to do this. It needs Contents: read and write.',
  busy: 'GitHub is busy. Your reviews are safe here and will sync later.',
  unreadable: `The file in ${REPO} is damaged, so it was left alone. Restore an older version on GitHub.`,
  newer: 'The other device has a newer version of the app. Update the app here first.',
  storage: 'This device did not let the app read or save its data, so nothing was synced.',
  failed: 'GitHub has a problem. Your reviews are safe here and will sync later.',
}
const needsKey = computed(() => ['bad-key', 'no-repo', 'read-only'].includes(problem.value ?? ''))
const waits = computed(() => ['offline', 'busy', 'failed'].includes(problem.value ?? ''))

const code = computed(() => {
  if (view.value !== 'code' || !access.value) return
  const { size, data } = encode(access.value.key, { ecc: 'M', border: 4 })
  return { size, path: data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : []))).join('') }
})

async function sync() {
  if (!access.value) return
  if (busy.value) { again = true; return }
  busy.value = true
  do {
    again = false
    const using = access.value
    try {
      const { username, changed } = await syncDevice(using, props.username)
      if (changed || !props.username) emit('synced', username)
      // Stopped, or another key was added meanwhile.
      if (access.value !== using) continue
      problem.value = undefined
      status.value = `Synced ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    } catch (e) {
      if (access.value === using) problem.value = e instanceof DeviceError ? e.problem : 'failed'
    }
  } while (again && access.value)
  busy.value = false
}
defineExpose({ sync })

function start(next: Access) {
  try { keepAccess(next) } catch { problem.value = 'storage'; return }
  access.value = next
  pasted.value = ''
  scanned.value = undefined
  open.value = false
  view.value = 'menu'
  sync()
}

/** A code could hold a stranger's key, and syncing would send them every game. */
async function useKey(key: string, fromCode = false) {
  view.value = 'key'
  connecting.value = true
  problem.value = undefined
  try {
    const next = await checkKey(key)
    if (fromCode) { scanned.value = next; view.value = 'confirm' } else start(next)
  } catch (e) {
    problem.value = e instanceof DeviceError ? e.problem : 'failed'
  }
  connecting.value = false
}

function toggle() {
  open.value = !open.value
  view.value = access.value ? 'menu' : 'key'
  pasted.value = ''
}

function stopSyncing() {
  forgetAccess()
  access.value = undefined
  open.value = false
  problem.value = undefined
  status.value = ''
}

const onVisible = () => { sync() }
onMounted(async () => {
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', onVisible)
  sync()
  try { canScan.value = (await BarcodeDetector.getSupportedFormats()).includes('qr_code') } catch { /* No reader here: pasting stays. */ }
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisible)
  window.removeEventListener('online', onVisible)
})
</script>

<template>
  <section aria-label="Sync between devices">
    <div class="line">
      <p v-if="access && !problem" role="status">{{ busy ? 'Syncing...' : status }}</p>
      <button v-if="access && !needsKey" type="button" class="link" :disabled="busy" @click="sync">Sync now</button>
      <button type="button" class="link" :aria-expanded="open" @click="toggle">{{ !access ? 'Sync phone and PC' : needsKey ? 'Fix the key' : 'Sync settings' }}</button>
    </div>
    <p v-if="problem && !connecting" :class="{ error: !waits }" :role="waits ? 'status' : 'alert'">{{ problems[problem] }}</p>

    <div v-if="open" class="panel">
      <template v-if="view === 'menu'">
        <p>GitHub account: <strong>{{ access?.owner }}</strong></p>
        <button type="button" @click="view = 'code'">Show the code for my phone</button>
        <button type="button" @click="view = 'key'">Use another key</button>
        <button type="button" @click="stopSyncing">Stop syncing on this device</button>
        <p class="hint">Stopping removes the key here. Your games and reviews stay. The key itself still works until you delete it on GitHub.</p>
      </template>

      <template v-else-if="code">
        <svg class="code" :viewBox="`0 0 ${code.size} ${code.size}`" role="img" aria-label="Code with your sync key"><path :d="code.path" /></svg>
        <p>On your phone, open imChess, tap "Sync phone and PC", then "Scan the code". Anyone who scans this gets your key, so do not share a picture of it.</p>
        <button type="button" @click="view = 'menu'">Hide the code</button>
      </template>

      <template v-else-if="view === 'confirm' && scanned">
        <p>Is <strong>{{ scanned.owner }}</strong> your GitHub account? Your games will be sent there.</p>
        <button type="button" class="main" @click="start(scanned)">Yes, start syncing</button>
        <button type="button" @click="scanned = undefined; view = 'key'">No, cancel</button>
      </template>

      <ScanCode v-else-if="view === 'scan'" @read="useKey($event, true)" @close="view = 'key'" />

      <form v-else @submit.prevent="useKey(pasted)">
        <template v-if="canScan">
          <p>Set up your PC first. Then show the code there and scan it here.</p>
          <button type="button" class="main" :disabled="connecting" @click="problem = undefined; view = 'scan'">Scan the code</button>
          <p>Or set it up without your PC:</p>
        </template>
        <ol>
          <li><a :href="`https://github.com/new?name=${REPO}&visibility=private`" target="_blank" rel="noopener">Create a private repository</a> named {{ REPO }}.</li>
          <li><a href="https://github.com/settings/personal-access-tokens/new?name=imChess+sync&contents=write&expires_in=none" target="_blank" rel="noopener">Create a key</a>. Under "Repository access", choose "Only select repositories" and pick {{ REPO }}.</li>
          <li>Paste the key here.</li>
        </ol>
        <label for="sync-key">GitHub key</label>
        <input id="sync-key" v-model="pasted" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" :disabled="connecting">
        <button :class="{ main: !canScan }" :disabled="connecting || !pasted.trim()">{{ connecting ? 'Checking the key...' : 'Start syncing' }}</button>
        <p class="hint">The key stays in this browser. Your games, reviews and move log go to that repository only. Your AI keys are not included.</p>
      </form>
    </div>
  </section>
</template>

<style scoped>
section { margin-bottom: .5rem; }
.line { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; column-gap: .75rem; font-size: .875rem; }
p { margin: .25rem 0 .5rem; }
.line p { margin: 0; color: var(--muted); font-variant-numeric: tabular-nums; }
.line p:empty { display: none; }
.error { color: var(--pink-text); }
.hint { color: var(--muted); font-size: .9rem; }
.panel { padding: 1rem; border-radius: 16px; background: var(--tint); }
.panel, form { display: grid; gap: .5rem; }
.panel p { margin: 0; }
ol { margin: 0; padding-left: 1.25rem; }
li { padding: .25rem 0; }
a { color: var(--ink); text-underline-offset: 4px; }
input { min-height: 52px; min-width: 0; padding: 0 .9rem; border: 2px solid var(--ink); border-radius: 12px; background: var(--card); color: inherit; font: inherit; }
.code { display: block; width: 100%; max-width: 20rem; margin: 0 auto; background: #fff; fill: #000; border-radius: 12px; }
</style>
