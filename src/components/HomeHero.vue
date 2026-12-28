<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { inDays } from '../domain/review'
import PawnLogo from './PawnLogo.vue'

/** The top of Home: what there is to do today, and the large piece. */
const props = defineProps<{
  /** False until the saved games are read. */
  ready: boolean
  /** Puzzles to do today. */
  due: number
  /** Days until the next puzzle, when none is due. */
  nextIn?: number
  /** Blunders not reviewed yet. */
  fresh: number
  /** No games yet. The slot then asks for a name. */
  empty: boolean
  /** Getting new games. */
  busy: boolean
  /** Today's puzzles are done, so the pawn is a queen. */
  earned: boolean
}>()
defineEmits<{ solve: []; review: []; sync: [] }>()

/** One word group for each line, which leaves the right side to the piece. The big number stands above them. */
const lines = computed(() => {
  if (props.due) return [props.due === 1 ? 'puzzle' : 'puzzles', 'due']
  // Without the number: hundreds of blunders would only discourage.
  if (props.fresh) return ['New', props.fresh === 1 ? 'blunder' : 'blunders', 'to review']
  if (props.nextIn) return ['Done for', 'today']
  return props.empty ? ['Learn', 'from your', 'blunders'] : ['No', 'puzzles', 'due']
})

// Everything below is only for show. No tap waits for it, and each animation removes itself.
const OUT = 'cubic-bezier(.23, 1, .32, 1)'
const IN_OUT = 'cubic-bezier(.77, 0, .175, 1)'
const UP = 'cubic-bezier(.33, 1, .68, 1)'
const DOWN = 'cubic-bezier(.32, 0, .67, 0)'

const root = ref<HTMLElement>()
let live: Animation[] = []
let cover: HTMLElement | undefined

const find = (selector: string) => root.value!.querySelector<HTMLElement>(selector)!
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Shows the first frame while waiting for its delay, and nothing after its end. */
function run(el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
  const animation = el.animate(frames, { fill: 'backwards', ...options })
  live.push(animation)
  return animation
}

function stop() {
  live.forEach((a) => a.cancel())
  live = []
  cover?.remove()
  cover = undefined
}

const land = (body: Element, delay: number, much: number) => {
  run(body, [{ scale: '1 1' }, { scale: `${1 + 0.1 * much} ${1 - 0.13 * much}`, offset: 0.35, easing: OUT }, { scale: '1 1' }], { duration: 260, delay })
}
const bump = (delay: number) => run(find('.buttons'), [{ translate: '0 0' }, { translate: '0 5px', offset: 0.3 }, { translate: '0 0' }], { duration: 240, delay, easing: OUT })

/** When the app opens: three hops from far away, each longer and heavier. */
function arrive() {
  const pawn = find('.pawn')
  if (calm()) return void run(pawn, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 })
  const stops = [{ t: 0, s: 0.2, x: 40, y: -150 }, { t: 360, s: 0.38, x: 32, y: -112 }, { t: 760, s: 0.65, x: 18, y: -60 }, { t: 1220, s: 1, x: 0, y: 0 }]
  const REST = 90
  const frame = (t: number, scale: number, x: number, y: number, easing: string): Keyframe => ({ offset: t / 1220, scale, translate: `${x}px ${y}px`, easing })
  const frames = stops.flatMap(({ t, s, x, y }, i) => {
    const from = stops[i - 1]
    if (!from) return [frame(t, s, x, y, UP)]
    const top = frame((from.t + t + REST) / 2, (from.s + s) / 2, (from.x + x) / 2, (from.y + y) / 2 - 30 - 22 * i, DOWN)
    return [top, frame(t, s, x, y, UP), ...(t < 1220 ? [frame(t + REST, s, x, y, UP)] : [])]
  })
  run(pawn, frames, { duration: 1220 })
  run(pawn, [{ opacity: 0 }, { opacity: 1 }], { duration: 120 })
  const body = find('.pawn .body')
  land(body, 360, 0.7)
  land(body, 760, 0.9)
  land(body, 1220, 1.1)
  bump(1220)
}

/** Call just before Home makes way for a puzzle: the pawn's head grows into that screen.
 * A picture of Home lies over the new screen, which can be used at once below it. */
function leave() {
  // Keeps the pawn where it is if it was still on its way.
  const posed = live.filter((a) => a.playState === 'running').map((a) => (a.effect as KeyframeEffect).target as HTMLElement)
  live.forEach((a) => { if (a.playState === 'running') a.commitStyles() })
  const page = root.value!.parentElement!
  // The whole of Home: the top is only its left side on a computer.
  const [a, b] = [root.value!, page].map((el) => el.getBoundingClientRect())
  const box = { left: Math.min(a.left, b.left), width: Math.max(a.right, b.right) - Math.min(a.left, b.left) }
  const head = find('.head').getBoundingClientRect()
  const copy = page.cloneNode(true) as HTMLElement
  copy.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'))
  posed.forEach((el) => el.removeAttribute('style'))
  stop()
  // The queen has no round head to grow.
  if (props.earned) return

  const mine = cover = document.createElement('div')
  cover.inert = true
  cover.ariaHidden = 'true'
  cover.className = 'home-cover'
  cover.style.cssText = `left: ${box.left}px; width: ${box.width}px`
  copy.style.cssText = `position: absolute; top: ${b.top}px; left: ${b.left - box.left}px; width: ${b.width}px`
  cover.append(copy)
  document.body.append(cover)
  const done = (last: Animation) => { last.onfinish = () => { if (cover === mine) stop() } }
  if (calm()) return done(run(cover, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'both' }))

  const flood = document.createElement('div')
  const x = head.left - box.left + head.width / 2
  const y = head.top + head.height / 2
  flood.style.cssText = `position: absolute; left: ${x - head.width / 2}px; top: ${y - head.width / 2}px; width: ${head.width}px; aspect-ratio: 1; border-radius: 50%; background: var(--work)`
  cover.append(flood)
  // Until the corner furthest away is covered.
  const reach = Math.hypot(Math.max(x, box.width - x), Math.max(Math.abs(y), Math.abs(innerHeight - y)))
  run(copy.querySelector('.pawn .body')!, [{ scale: '1 1' }, { scale: '1.05 .92' }], { duration: 110, easing: OUT, fill: 'both' })
  run(flood, [{ scale: 1 }, { scale: (2.1 * reach) / head.width }], { duration: 420, delay: 90, easing: IN_OUT, fill: 'both' })
  done(run(cover, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, delay: 450, easing: OUT, fill: 'both' }))
}

/** After a finished round: the pawn crouches, jumps out of the picture and lands as the queen. */
function crown() {
  stop()
  const queen = find('.queen')
  if (calm()) return void run(queen, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 })
  const pawn = find('.pawn')
  const body = find('.pawn .body')
  const LANDS = 1230
  const high = root.value!.offsetHeight
  run(pawn, [{ visibility: 'visible' }, { visibility: 'visible' }], { duration: 930 })
  run(body, [{ scale: '1 1' }, { scale: '1.12 .8' }], { duration: 260, delay: 350, easing: OUT })
  run(body, [{ scale: '1.12 .8' }, { scale: '.94 1.1' }], { duration: 120, delay: 610, easing: OUT, fill: 'forwards' })
  run(pawn, [{ translate: '0 0' }, { translate: `0 -${Math.max(460, high)}px` }], { duration: 320, delay: 610, easing: UP })
  run(queen, [{ translate: `0 -${Math.max(380, high)}px`, easing: DOWN }, { translate: '0 0' }], { duration: 300, delay: LANDS - 300 })
  land(find('.queen .body'), LANDS, 1.2)
  bump(LANDS)
  root.value!.querySelectorAll('.ball').forEach((ball, i) => {
    run(ball, [{ translate: '0 0', easing: UP }, { translate: '0 -9px', offset: 0.4, easing: DOWN }, { translate: '0 0' }], { duration: 320, delay: LANDS + 40 + i * 55 })
  })
}

// Once, when the app opens. After that the pawn stands still.
const unwatch = watch(() => props.ready, async (ready) => {
  if (!ready) return
  await nextTick()
  unwatch()
  if (!props.earned) arrive()
}, { immediate: true, flush: 'post' })
onBeforeUnmount(stop)
defineExpose({ leave, crown, stop })
</script>

<template>
  <section ref="root" class="hero" :class="{ asks: empty }" :aria-label="empty ? 'Start' : 'Puzzles'">
    <h1 aria-label="imChess"><PawnLogo />mChess</h1>
    <template v-if="ready">
      <!-- The feet are the same, so one can turn into the other. -->
      <div class="piece pawn" :class="{ away: earned, far: empty }">
        <svg class="body" viewBox="0 0 100 130" aria-hidden="true"><circle class="head" cx="50" cy="52" r="25" /><path d="M31 84h38c0 15 7 22 18 29q4 13-6 13H19q-10 0-6-13c11-7 18-14 18-29z" /></svg>
      </div>
      <div v-if="earned" class="piece queen">
        <svg class="body" viewBox="0 0 100 130" aria-hidden="true">
          <path class="crown" d="M9 30l19 21 5-31 17 27 17-27 5 31 19-21-12 47H21z" />
          <circle v-for="[x, y] in [[8, 23], [32, 12], [68, 12], [92, 23]]" :key="x" class="ball" :cx="x" :cy="y" r="7.5" />
          <path d="M31 84h38c0 15 7 22 18 29q4 13-6 13H19q-10 0-6-13c11-7 18-14 18-29z" />
        </svg>
      </div>
      <h2><span v-if="due" class="count">{{ due }} </span><template v-for="(line, i) in lines" :key="i"><br v-if="i">{{ line }} </template></h2>
      <p v-if="nextIn && !due && !fresh">The next puzzle comes {{ inDays(nextIn) }}.</p>
      <div class="buttons">
        <button v-if="due" class="main" @click="$emit('solve')">Solve</button>
        <button v-else-if="fresh" class="main" @click="$emit('review')">Review</button>
        <button v-else-if="!empty" class="main" :disabled="busy" @click="$emit('sync')">{{ busy ? 'Getting your games...' : 'Get new games' }}</button>
        <slot v-else />
      </div>
    </template>
  </section>
</template>

<style scoped>
.hero { position: relative; isolation: isolate; display: flex; flex-direction: column; min-height: 22.75rem; margin: 0 -1.25rem .5rem; padding: 1rem 1.25rem 1.25rem; overflow: hidden; background: var(--home); color: var(--home-text); fill: currentColor; }
h1 { padding: 0; font-size: 1.5rem; }
h1 svg { height: .82em; margin-right: .08em; }
h2 { margin: 1.625rem 0 0; font-size: clamp(2.5rem, 11.8vw, 2.875rem); line-height: .98; letter-spacing: -.04em; }
p { max-width: 9.75rem; margin: .75rem 0 1rem; line-height: 1.35; }
/* Cropped by the edge. Behind the text and the buttons. */
.count { display: block; margin: -.03em 0 .09em -.03em; font-size: clamp(5.75rem, 27vw, 6.5rem); line-height: .78; font-variant-numeric: lining-nums; }
/* A chessboard, barely seen. Tilted like the pawn. */
.hero::before { content: ''; position: absolute; inset: -40%; z-index: -2; pointer-events: none; rotate: -10deg; background: conic-gradient(var(--home-square) 25%, transparent 0 50%, var(--home-square) 0 75%, transparent 0) 50% 50% / 144px 144px; }
.piece { position: absolute; z-index: -1; transform-origin: 50% 97%; pointer-events: none; }
.body { display: block; width: 100%; overflow: visible; transform-origin: 50% 97%; }
/* Longer words and narrow screens push it further out, so its head never touches the text. */
.pawn { --out: 42px; right: calc(-58px - var(--out) - clamp(0px, (390px - 100vw) * .7, 50px)); bottom: 24px; width: 290px; rotate: -10deg; }
/* Squashing widens it to the right, so its left foot stays hidden behind the buttons. */
.pawn .body { transform-origin: 10% 97%; }
/* From the top, so an error message below does not move it. */
.far { --out: 48px; top: -35px; bottom: auto; }
/* No games yet: room for the name field. */
.asks { min-height: 27.25rem; }
.asks .buttons { padding-top: 1.75rem; background: none; box-shadow: none; }
.queen { right: -30px; bottom: 52px; width: 204px; rotate: 8deg; }
.away { visibility: hidden; }
.crown { stroke: currentColor; stroke-width: 5; stroke-linejoin: round; }
.buttons { display: flex; flex-wrap: wrap; gap: .625rem; margin-top: auto; }
.buttons:has(button) { border-radius: 16px; background: var(--home); box-shadow: 0 0 0 5px var(--home); }
/* A ring in the colour of the page top cuts the button out of the piece behind it. */
.buttons :deep(button) { min-height: 66px; padding: 0 .875rem; border: 0; border-bottom: var(--edge) solid; border-radius: 16px; white-space: nowrap; transition: transform 140ms cubic-bezier(.23, 1, .32, 1); }
.buttons :deep(button:active:enabled) { transform: var(--press); }
.buttons :deep(.main) { flex: 1; border-color: var(--home-button-edge); background: var(--home-text); color: var(--on-home-button); }
/* Not see-through, because the piece is behind it. */
.buttons :deep(.main:disabled) { opacity: 1; color: color-mix(in srgb, var(--on-home-button) 60%, var(--home-text)); }
.buttons :focus-visible { outline-color: currentColor; outline-offset: -8px; }
.ball { transform-box: fill-box; transform-origin: 50% 100%; }
/* A computer: the top is the left side, as high as the window. The sizes follow the height, so the piece stays below the text. */
@media (min-width: 900px) {
  .hero { position: sticky; top: 0; height: 100vh; min-height: 32rem; margin: 0; padding: 1.5rem; }
  h1 { font-size: 1.75rem; }
  h2 { margin-top: min(3rem, 5vh); font-size: min(4rem, 8vh); }
  .count { font-size: min(11rem, 20vh); }
  p { max-width: 14rem; font-size: 1.125rem; }
  .pawn { --wide: min(33rem, 50vh); right: calc(var(--wide) * -.24); bottom: 2.25rem; width: var(--wide); }
  .far { --wide: min(28rem, 48vh); top: auto; bottom: 4.5rem; }
  .queen { right: -3.5rem; bottom: 2.5rem; width: min(25rem, 42vh); }
  .buttons :deep(.main) { font-size: 1.25rem; }
}
</style>

<style>
/* Outside #app, over the next screen. */
.home-cover { position: fixed; z-index: 10; top: 0; bottom: 0; overflow: hidden; background: var(--page); pointer-events: none; }
</style>
