<script setup lang="ts">
import { encode } from 'uqr'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { checkKey, DeviceError, forgetAccess, keepAccess, loadAccess, REPO, syncDevice, type Access, type DeviceProblem } from '../services/github'
import BigPiece from './BigPiece.vue'
import PageTop from './PageTop.vue'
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
/** The problem has its own main button, so "Sync now" is the second one. */
const hasFix = computed(() => refused.value || ['no-repo', 'public', 'unreadable'].includes(problem.value ?? ''))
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

const title = computed(() => {
  if (view.value === 'code') return 'Show the code'
  if (view.value === 'scan') return 'Scan the code'
  if (view.value === 'settings') return label.value || 'Sync'
  if (!role.value) return 'Same games on every device'
  if (role.value === 'first') return 'Start syncing'
  return access.value ? 'Change the key' : 'Add this device'
})
const back = computed(() => ({ code: 'Hide the code', scan: 'Cancel', settings: 'Your games', setup: role.value ? 'Back' : 'Your games' })[view.value])
/** The rooks stand straight when all is synced, and only one is left, lying down, when sync stopped. */
const pose = computed(() => (view.value !== 'settings' ? 'tilted' : stopped.value ? 'fallen' : waits.value ? 'tilted' : ''))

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
      status.value = `Synced ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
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
  if (view.value === 'code') { view.value = step.value === 'other' ? 'setup' : 'settings'; return }
  if (view.value === 'scan') { view.value = 'setup'; return }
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
}, { immediate: true }) // It can be created already open, when Sync is tapped before the games are read.

const root = ref<HTMLElement>()
// The tapped button is gone, so the new heading takes the focus.
watch([() => props.open, view, role, step], async () => {
  if (!props.open) return
  await nextTick()
  window.scrollTo(0, 0)
  const heading = root.value?.querySelector<HTMLElement>('h2[tabindex]') ?? root.value?.querySelector<HTMLElement>('h1')
  heading?.focus({ preventScroll: true })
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
  if (!keyProblem.value) return
  await nextTick()
  root.value?.querySelector<HTMLElement>('#sync-key')?.focus()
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
  <section v-if="open" ref="root" class="sides" aria-label="Sync">
    <PageTop :title="title" :back="back" @back="goBack">
      <BigPiece v-if="pose !== 'fallen'" kind="rook" class="rook second" :class="pose" />
      <BigPiece kind="rook" class="rook" :class="pose" />
    </PageTop>

    <div v-if="code" class="rest">
      <div class="frame"><svg :viewBox="`0 0 ${code.size} ${code.size}`" role="img" aria-label="Code with your sync key"><path :d="code.path" /></svg></div>
      <p>On your other device, open imChess, tap "..." and then "Sync". Choose "I already sync on another device".</p>
      <p class="hint">The code holds your key, so do not share a picture of it.</p>
    </div>

    <div v-else-if="view === 'scan'" class="rest">
      <ScanCode @read="useKey($event, true)" @use-key="choose('next', true)">
        <p>On your other device, open imChess, tap "..." and then "Sync". Then tap "Show the code".</p>
      </ScanCode>
    </div>

    <div v-else-if="view === 'settings'" class="rest">
      <p class="visually-hidden" role="status">{{ label }}</p>
      <p v-if="problem" role="status">{{ problems[problem] }}</p>
      <p v-else>Your games are in {{ access?.owner }}'s private repository on GitHub.</p>
      <button v-if="problem === 'no-repo'" class="main" @click="choose('first')">Set it up again</button>
      <a v-else-if="problem === 'public'" class="button main" :href="`${page}/settings`" target="_blank" rel="noopener">Open GitHub</a>
      <a v-else-if="problem === 'unreadable'" class="button main" :href="`${page}/commits`" target="_blank" rel="noopener">See older versions</a>
      <button v-else-if="refused" class="main" @click="addKey">Add a new key</button>
      <button :class="hasFix ? 'other' : 'main'" :disabled="busy" @click="sync">{{ busy ? 'Syncing...' : 'Sync now' }}</button>
      <div class="cards">
        <template v-if="!refused">
          <button class="thin" @click="step = 'key'; view = 'code'"><strong>Show the code</strong><small>For another device</small></button>
          <button class="thin" @click="addKey"><strong>Use another key</strong></button>
        </template>
        <button class="thin" @click="stopSyncing"><strong>Stop syncing</strong><small>On this device</small></button>
      </div>
      <p class="hint">Stopping removes the key here. Your games and reviews stay. The key itself works until you delete it on GitHub.</p>
    </div>

    <div v-else-if="!role" class="rest">
      <p>Review on any of them, also offline. It is your backup too. You need a GitHub account.</p>
      <button class="main" @click="choose('first')">This is my first device</button>
      <button class="other" @click="choose('next')">I already sync on another device</button>
    </div>

    <ol v-else class="rest">
      <li v-for="(s, i) in steps" :key="s" :aria-current="s === step ? 'step' : undefined">
        <!-- A step can be opened again, or skipped by someone who did it before. -->
        <component :is="s === 'repo' || s === 'key' ? 'button' : 'div'" v-if="s !== step" class="thin" @click="(s === 'repo' || s === 'key') && (step = s)">
          <strong>{{ i + 1 }}. {{ TITLES[s] }}</strong>
          <small><svg v-if="isDone(s)" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5.5 5.5L20 7" /></svg>{{ isDone(s) ? 'Done' : 'Next' }}</small>
        </component>
        <div v-else class="now">
          <h2 tabindex="-1">{{ steps.length > 1 ? `${i + 1}. ` : '' }}{{ TITLES[s] }}</h2>
          <template v-if="s === 'repo'">
            <p>GitHub opens with everything filled in. Tap "Create repository" there, then come back.</p>
            <a class="button main" :href="`https://github.com/new?name=${REPO}&visibility=private`" target="_blank" rel="noopener" @click="step = 'key'">Open GitHub</a>
          </template>
          <form v-else-if="s === 'key'" @submit.prevent="useKey(pasted)">
            <p>Choose "Only select repositories" and pick {{ REPO }}. Then generate the key, copy it and paste it here.</p>
            <a class="button" :class="pasted ? 'other' : 'main'" :href="newKeyPage" target="_blank" rel="noopener">Open GitHub</a>
            <label for="sync-key">Key from GitHub</label>
            <input
              id="sync-key" v-model="pasted" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" :disabled="connecting"
              :aria-invalid="!!keyProblem" aria-describedby="key-error" @paste="onPaste"
            >
            <p v-if="keyProblem && !connecting" id="key-error" class="error" role="alert">{{ problems[keyProblem] }}</p>
            <button v-if="pasted" class="main" :disabled="connecting">{{ connecting ? 'Checking the key...' : 'Start syncing' }}</button>
            <p class="hint">The key stays in this browser. AI keys are never sent.</p>
          </form>
          <template v-else-if="s === 'other'">
            <p>This device is ready. If your other device has a camera, it can scan a code. If not, make a second key there.</p>
            <button class="main" @click="view = 'code'">Show the code</button>
            <button class="other" @click="$emit('close')">Do it later</button>
          </template>
          <template v-else-if="s === 'scan'">
            <p>On your other device, open Sync and show the code.</p>
            <button class="main" :disabled="connecting" @click="keyProblem = undefined; view = 'scan'">{{ connecting ? 'Checking the key...' : 'Open the camera' }}</button>
            <button class="other" @click="choose('next', true)">Use a new key instead</button>
          </template>
          <template v-else-if="scanned">
            <p>Is <strong>{{ scanned.owner }}</strong> your GitHub account? Your games will be sent there.</p>
            <button class="main" @click="start(scanned)">Yes, start syncing</button>
            <button class="other" @click="begin()">No, cancel</button>
          </template>
          <p v-if="s !== 'key' && keyProblem && !connecting" class="error" role="alert">{{ problems[keyProblem] }}</p>
        </div>
      </li>
    </ol>
  </section>
</template>

<style scoped>
/* Two rooks: the same games in two places. */
.rook { right: -1.25rem; width: 9.5rem; color: var(--best); transition: rotate 260ms cubic-bezier(.23, 1, .32, 1); }
.second { right: 4.25rem; width: 6.5rem; color: var(--work-text); }
.tilted { rotate: -10deg; }
.rook.fallen { --wide: 7rem; right: calc(var(--wide) * .22); bottom: calc(var(--wide) * -.2); width: var(--wide); rotate: -84deg; transform-origin: 50% 50%; color: var(--blunder); }

.rest { display: grid; align-content: start; gap: .625rem; margin: 0; padding: 1.25rem 0 .5rem; list-style: none; }
.now, form, .cards { display: grid; gap: .625rem; }
li + li .now { padding-top: .625rem; }
.now { padding-bottom: .625rem; }
.cards { margin-top: .625rem; }
h2 { margin: 0; font-size: 1.75rem; text-wrap: balance; outline: none; }
p { margin: 0 0 .375rem; font-size: 1.0625rem; overflow-wrap: anywhere; text-wrap: pretty; }
.hint { margin: .375rem 0 0; color: var(--muted); font-size: .9375rem; }
.main:disabled { opacity: .7; }
.other { min-height: 56px; border: 0; border-radius: 14px; background: var(--tint); }
.thin small { display: flex; flex: none; align-items: center; gap: .25rem; }
.thin svg { width: 14px; fill: none; stroke: currentColor; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
label { margin-top: .625rem; font-size: 1.0625rem; font-weight: 700; }
input { width: 100%; min-width: 0; min-height: 56px; padding: 0 1rem; border: 2px solid var(--text); border-radius: 16px; background: var(--second); color: var(--on-second); font: 700 1.125rem 'Instrument Sans', system-ui, sans-serif; }
.error { margin: 0; padding: .5rem .75rem; border-radius: 10px; background: var(--blunder); color: var(--on-blunder); font-size: .9375rem; }
.frame { padding: .625rem; border-bottom: var(--edge) solid var(--card-edge); border-radius: 16px; background: var(--card); }
.frame svg { display: block; width: 100%; max-height: 60vh; border-radius: 8px; background: var(--code-paper); fill: var(--code-ink); }
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (min-width: 900px) {
  .rook { --wide: min(24rem, 44vh); width: var(--wide); }
  .rook:not(.fallen) { right: -2.5rem; }
  .rook.fallen { --wide: min(19rem, 36vh); }
  .rook.second { right: calc(var(--wide) * .55); width: calc(var(--wide) * .66); }
  .rest { align-content: center; width: 100%; max-width: 40rem; min-height: 100vh; padding: 2.5rem; }
  h2 { font-size: 2.25rem; }
  .frame { max-width: 26rem; }
}
@media (prefers-reduced-motion: reduce) { .rook { transition: none; } }
</style>
