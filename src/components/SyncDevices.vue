<script setup lang="ts">
import { encode } from 'uqr'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { checkKey, DeviceError, forgetAccess, keepAccess, loadAccess, REPO, syncDevice, type Access, type DeviceProblem } from '../services/github'
import PieceArt from './PieceArt.vue'
import ScanCode from './ScanCode.vue'

/** Stays mounted while closed, so syncing goes on. Home shows its state in the menu, and any problem. */
const props = defineProps<{ username: string; open: boolean }>()
const emit = defineEmits<{ /** Something arrived from the other device. */ synced: [username: string]; close: [] }>()

const access = shallowRef(loadAccess())
type Step = 'repo' | 'key' | 'other' | 'scan' | 'confirm'
const view = ref<'settings' | 'setup' | 'scan' | 'code'>('settings')
const step = ref<Step>('repo')
/** Is this the first device with sync, or does another one have it already? */
const role = ref<'first' | 'next'>()
/** A key instead of a scan, although this device could scan. */
const byKey = ref(false)
const pasted = ref('')
/** Read from a code, and not trusted until the owner knows the account. */
const scanned = shallowRef<Access>()
const connecting = ref(false)
const busy = ref(false)
const status = ref('')
/** From syncing with the saved key. */
const problem = ref<DeviceProblem>()
/** From the key being added; a saved key may still work. */
const keyProblem = ref<DeviceProblem>()
const canScan = ref(false)
/** Asked for while another sync was running. */
let again = false
/** Leaving, or starting over, cancels a key that is still being checked. */
let attempt = 0

const problems: Record<DeviceProblem, string> = {
  offline: 'No connection to GitHub. Your reviews are safe here and will sync later.',
  'not-a-key': 'That is not a sync key. It should start with github_pat_.',
  'bad-key': 'GitHub no longer accepts the key. Your reviews are safe on this device.',
  'no-repo': `This key cannot find ${REPO}. Check that you created it and picked it for the key.`,
  public: `${REPO} is public, and your games contain real names. Nothing was sent. Make it private on GitHub.`,
  'read-only': 'The key may only read. Make a new one with Contents set to read and write.',
  busy: 'GitHub is busy. Your reviews are safe here and will sync later.',
  unreadable: `The file in ${REPO} is damaged, so it was left alone. Restore an older version on GitHub.`,
  newer: 'Your other device has a newer version of the app. Update the app here first.',
  storage: 'This browser does not let the app read or save its data, so nothing was synced.',
  failed: 'GitHub has a problem. Your reviews are safe here and will sync later.',
}
const waits = computed(() => ['offline', 'busy', 'failed'].includes(problem.value ?? ''))
/** Something only the owner can solve. */
const stopped = computed(() => (access.value && problem.value && !waits.value ? problems[problem.value] : ''))
const refused = computed(() => problem.value === 'bad-key' || problem.value === 'read-only')
const label = computed(() => {
  if (!access.value) return 'Sync (optional)'
  if (stopped.value) return 'Sync stopped'
  return busy.value ? 'Syncing...' : waits.value ? 'Will sync later' : status.value
})
const page = computed(() => `https://github.com/${access.value?.owner}/${REPO}`)
/** GitHub wants a different name for every key. */
const newKeyPage = computed(() => `https://github.com/settings/personal-access-tokens/new?name=${encodeURIComponent(`imChess sync ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`)}&contents=write&expires_in=none`)

const TITLES: Record<Step, string> = { repo: 'A private place on GitHub', key: 'A key for this device', other: 'Your other device', scan: 'Scan the code', confirm: 'Your GitHub account' }
const steps = computed<Step[]>(() => (role.value === 'first' ? ['repo', 'key', 'other'] : canScan.value && !byKey.value ? ['scan', 'confirm'] : ['key']))
const isDone = (s: Step) => steps.value.indexOf(s) < steps.value.indexOf(step.value)

const code = computed(() => {
  if (view.value !== 'code' || !access.value) return
  const { size, data } = encode(access.value.key, { ecc: 'M', border: 4 })
  return { size, path: data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : []))).join('') }
})

let running: Promise<void> | undefined
function sync() {
  if (!access.value) return
  if (running) again = true
  else running = run().finally(() => { running = undefined })
  return running
}

async function run() {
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
defineExpose({ sync, label, stopped, active: computed(() => !!access.value) })

function cancelCheck() {
  attempt++
  connecting.value = false
  scanned.value = undefined
}

function begin(first: Step = steps.value[0]) {
  cancelCheck()
  keyProblem.value = undefined
  pasted.value = ''
  step.value = first
  view.value = 'setup'
}

function choose(next: 'first' | 'next', withKey = false) {
  role.value = next
  byKey.value = withKey
  begin()
}

function goBack() {
  if (view.value !== 'setup' || !role.value) return emit('close')
  cancelCheck()
  if (access.value) view.value = 'settings'
  else role.value = undefined
}

watch(() => props.open, () => {
  cancelCheck()
  role.value = undefined
  // Closing also takes the code with the key off the screen.
  if (access.value) view.value = 'settings'
  else begin()
})

async function start(next: Access) {
  const working = refused.value ? undefined : access.value
  try { keepAccess(next) } catch { keyProblem.value = 'storage'; return }
  access.value = next
  problem.value = undefined
  pasted.value = ''
  scanned.value = undefined
  if (role.value === 'first') step.value = 'other'
  else view.value = 'settings'
  await sync()
  if (refused.value && working && access.value === next) {
    // Only an upload shows that a key may not write: keep the one that works.
    const why = problem.value
    try { keepAccess(working) } catch { return }
    access.value = working
    problem.value = undefined
    choose('next', true)
    view.value = 'setup'
    keyProblem.value = why
    sync()
    return
  }
  // Do not hand a key that fails to the other device.
  if (stopped.value && step.value === 'other') view.value = 'settings'
}

const addKey = () => choose('next')

/** A code could hold a stranger's key, and syncing would send them every game. */
async function useKey(key: string, fromCode = false) {
  view.value = 'setup'
  const mine = ++attempt
  connecting.value = true
  keyProblem.value = undefined
  try {
    const next = await checkKey(key)
    if (mine !== attempt) return
    if (fromCode) { scanned.value = next; step.value = 'confirm' } else start(next)
  } catch (e) {
    if (mine !== attempt) return
    keyProblem.value = e instanceof DeviceError ? e.problem : 'failed'
  }
  connecting.value = false
}

/** Pasting is enough; the button is for typing and for trying again. */
function onPaste(e: ClipboardEvent) {
  e.preventDefault()
  pasted.value = e.clipboardData?.getData('text').trim() ?? ''
  if (pasted.value) useKey(pasted.value)
}

function stopSyncing() {
  forgetAccess()
  access.value = undefined
  problem.value = undefined
  status.value = ''
  role.value = undefined
  begin()
}

const onVisible = () => { sync() }
onMounted(async () => {
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', onVisible)
  sync()
  try {
    const formats = await BarcodeDetector.getSupportedFormats()
    // Already past the choice: do not change the steps under them.
    if (role.value === 'next') byKey.value = true
    canScan.value = formats.includes('qr_code')
  } catch { /* No reader here: pasting stays. */ }
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisible)
  window.removeEventListener('online', onVisible)
})
</script>

<template>
  <section v-if="open && (view === 'code' || view === 'scan')" class="full" aria-label="Sync">
    <button class="back" @click="view = view === 'code' && step !== 'other' ? 'settings' : 'setup'">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 5l-7 7 7 7" /></svg>{{ view === 'code' ? 'Hide the code' : 'Cancel' }}
    </button>
    <template v-if="code">
      <h1>Scan this with your other device</h1>
      <svg class="code" :viewBox="`0 0 ${code.size} ${code.size}`" role="img" aria-label="Code with your sync key"><path :d="code.path" /></svg>
      <p>Open imChess there, tap "Sync" at the bottom and choose "I already sync on another device". The code holds your key, so do not share a picture of it.</p>
    </template>
    <template v-else>
      <h1>Point at the code</h1>
      <ScanCode @read="useKey($event, true)" />
      <p>On your other device, open "Sync" at the bottom of imChess and show the code.</p>
    </template>
  </section>

  <section v-else-if="open" aria-label="Sync">
    <div class="hero" :class="{ stopped }">
      <PieceArt v-if="view === 'setup'" san="R" class="piece second" />
      <PieceArt san="R" class="piece" />
      <button class="back" @click="goBack">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 5l-7 7 7 7" /></svg>{{ view === 'setup' && role ? 'Back' : 'Your games' }}
      </button>
      <h1>{{ view === 'setup' ? 'Same games on every device' : label || 'Sync' }}</h1>
      <p v-if="view === 'setup'">Review on any of them, also offline. It is your backup too. You need a GitHub account.</p>
      <p v-else-if="problem" role="status">{{ problems[problem] }}</p>
      <p v-else>Your games are in {{ access?.owner }}'s private repository on GitHub.</p>
    </div>

    <div v-if="view === 'settings'" class="settings">
      <p class="visually-hidden" role="status">{{ label }}</p>
      <button v-if="problem === 'no-repo'" class="main" @click="choose('first')">Set it up again</button>
      <a v-else-if="problem === 'public'" class="button main" :href="`${page}/settings`" target="_blank" rel="noopener">Open GitHub</a>
      <a v-else-if="problem === 'unreadable'" class="button main" :href="`${page}/commits`" target="_blank" rel="noopener">See older versions</a>
      <button v-if="refused" class="main" @click="addKey">Add a new key</button>
      <button :disabled="busy" @click="sync">Sync now</button>
      <template v-if="!refused">
        <button @click="step = 'key'; view = 'code'">Show the code for another device</button>
        <button @click="addKey">Use another key</button>
      </template>
      <button @click="stopSyncing">Stop syncing on this device</button>
      <p class="hint">Stopping removes the key here. Your games and reviews stay. The key itself works until you delete it on GitHub.</p>
    </div>

    <div v-else-if="!role" class="settings">
      <button class="main" @click="choose('first')">This is my first device</button>
      <button @click="choose('next')">I already sync on another device</button>
    </div>

    <ol v-else class="route">
      <li v-for="(s, i) in steps" :key="s" :class="{ now: s === step, done: isDone(s) }" :aria-current="s === step ? 'step' : undefined">
        <span class="square">
          <svg v-if="isDone(s)" viewBox="0 0 24 24" role="img" aria-label="Done"><path d="M5 12.5l5 5L19 7" /></svg>
          <template v-else>{{ i + 1 }}</template>
        </span>
        <div>
          <!-- A step can be opened again, or skipped by someone who did it before. -->
          <button v-if="s !== step && (s === 'repo' || s === 'key')" class="title" @click="step = s">{{ TITLES[s] }}</button>
          <h2 v-else class="title">{{ TITLES[s] }}</h2>

          <template v-if="s === step">
            <template v-if="s === 'repo'">
              <p>GitHub opens with everything filled in. Tap "Create repository" there, then come back.</p>
              <a class="button main" :href="`https://github.com/new?name=${REPO}&visibility=private`" target="_blank" rel="noopener" @click="step = 'key'">Open GitHub</a>
            </template>
            <form v-else-if="s === 'key'" @submit.prevent="useKey(pasted)">
              <p>Choose "Only select repositories" and pick {{ REPO }}. Then generate the key, copy it and paste it here.</p>
              <a class="button" :class="{ main: !pasted }" :href="newKeyPage" target="_blank" rel="noopener">Open GitHub</a>
              <label for="sync-key">Key from GitHub</label>
              <input id="sync-key" v-model="pasted" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" :disabled="connecting" @paste="onPaste">
              <button v-if="pasted" class="main" :disabled="connecting">{{ connecting ? 'Checking the key...' : 'Start syncing' }}</button>
              <p class="hint">The key stays in this browser. AI keys are never sent.</p>
            </form>
            <template v-else-if="s === 'other'">
              <p>This device is ready. If your other device has a camera, it can scan a code. If not, make a second key there.</p>
              <button class="main" @click="view = 'code'">Show the code</button>
              <button @click="$emit('close')">Do it later</button>
            </template>
            <template v-else-if="s === 'scan'">
              <p>On your other device, open Sync and show the code.</p>
              <button class="main" :disabled="connecting" @click="keyProblem = undefined; view = 'scan'">{{ connecting ? 'Checking the key...' : 'Open the camera' }}</button>
              <button class="link" @click="choose('next', true)">Cannot scan? Use a new key</button>
            </template>
            <template v-else-if="scanned">
              <p>Is <strong>{{ scanned.owner }}</strong> your GitHub account? Your games will be sent there.</p>
              <button class="main" @click="start(scanned)">Yes, start syncing</button>
              <button @click="begin()">No, cancel</button>
            </template>
            <p v-if="keyProblem && !connecting" class="error" role="alert">{{ problems[keyProblem] }}</p>
          </template>
        </div>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.hero, .full { position: relative; margin: 0 -1.25rem; padding: 0 1.25rem 1.5rem; overflow: hidden; background: var(--work); color: var(--work-text); }
.hero > :not(.piece) { position: relative; }
.hero :focus-visible, .full :focus-visible { outline-color: var(--work-text); }
.back { display: flex; align-items: center; gap: .75rem; height: 3.5rem; margin-left: -.25rem; padding: 0; border: 0; background: none; color: inherit; }
.back svg, .square svg { width: 24px; fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
h1 { max-width: 12rem; margin-top: 1.25rem; padding: 0; font-size: 2.625rem; text-wrap: balance; }
.hero p { max-width: 19rem; margin: .75rem 0 0; font-size: 1.0625rem; overflow-wrap: anywhere; text-wrap: pretty; }
.piece { position: absolute; top: 1.5rem; right: -3rem; width: 11rem; rotate: 8deg; fill: var(--best); stroke: var(--work); pointer-events: none; }
/* Two rooks: the same games in two places. */
.second { top: 1rem; right: 4.75rem; width: 6.5rem; rotate: -6deg; fill: var(--work-text); }
.stopped .piece { top: 0; rotate: 68deg; fill: var(--work-text); }
.full { min-height: 100dvh; margin-bottom: -1.25rem; }
.full h1 { max-width: none; margin: .5rem 0 1.25rem; font-size: 2.125rem; }
.full p { max-width: 26rem; margin: 1rem 0 0; font-size: 1.0625rem; }
.code { display: block; width: 100%; max-height: 60dvh; border-radius: 16px; background: var(--code-paper); fill: var(--code-ink); }
.settings { display: grid; gap: .625rem; padding-top: 1.25rem; }
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.route { margin: 1.25rem 0 0; padding: 0; list-style: none; }
.route li { display: grid; grid-template-columns: 44px minmax(0, 1fr); gap: .875rem; padding-bottom: .875rem; }
.square { display: grid; place-items: center; width: 44px; height: 44px; background: var(--tint); font: 800 1.25rem var(--display); }
.now .square { background: var(--text); color: var(--page); }
.done .square { background: var(--best); color: var(--on-best); }
li > div, form { display: grid; gap: .625rem; }
.title { min-height: 44px; margin: 0; padding: 0; border: 0; background: none; font: 500 1.1875rem/44px 'Instrument Sans', system-ui, sans-serif; letter-spacing: 0; text-align: left; }
.now .title { font-weight: 700; }
li p, .settings p { margin: 0; text-wrap: pretty; }
label { font-weight: 700; }
input { min-height: 52px; min-width: 0; padding: 0 .9rem; border: 2px solid var(--text); border-radius: 12px; background: var(--page); color: inherit; font: inherit; }
.link { justify-self: start; }
.hint { color: var(--muted); font-size: .9rem; }
.error { color: var(--blunder-text); }
</style>
