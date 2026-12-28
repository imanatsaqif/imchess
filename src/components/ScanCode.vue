<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import HomeMessage, { type Message } from './HomeMessage.vue'

/** The slot says where to find the code. */
const emit = defineEmits<{ read: [text: string]; /** The camera does not work here. */ useKey: [] }>()

const video = ref<HTMLVideoElement>()
const problem = shallowRef<Message>()
let stream: MediaStream | undefined
let closed = false

function stop() {
  closed = true
  stream?.getTracks().forEach((track) => track.stop())
}
onBeforeUnmount(stop)

onMounted(async () => {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } })
    if (closed) return stop()
    video.value!.srcObject = stream
    await video.value!.play()
    const reader = new BarcodeDetector({ formats: ['qr_code'] })
    while (!closed) {
      const text = (await reader.detect(video.value!))[0]?.rawValue
      if (closed) return
      if (text) { stop(); emit('read', text); return }
      await new Promise((resolve) => setTimeout(resolve, 150))
    }
  } catch (e) {
    if (closed) return
    stop()
    const name = (e as Error).name
    const [title, text] = name === 'NotAllowedError' ? ['The camera is blocked', "Allow it in the browser's site settings, or use a new key."]
      : name === 'NotFoundError' ? ['No camera found', 'You can use a new key instead.']
      : ['The camera did not work', 'You can use a new key instead.']
    problem.value = { title, text, bad: true, button: 'Use a key', act: () => emit('useKey') }
  }
})
</script>

<template>
  <HomeMessage v-if="problem" class="problem" :message="problem" :busy="false" />
  <template v-else>
    <div class="camera"><video ref="video" playsinline muted aria-label="Camera"></video></div>
    <slot />
  </template>
</template>

<style scoped>
.camera { position: relative; overflow: hidden; aspect-ratio: 1; max-height: 60vh; border-radius: 16px; background: var(--track); }
.camera::after { content: ''; position: absolute; inset: 0; width: 68%; max-height: 68%; aspect-ratio: 1; margin: auto; border: 4px solid var(--best); border-radius: 16px; }
video { display: block; width: 100%; height: 100%; object-fit: cover; }
.problem { margin-top: -1.25rem; }
@media (min-width: 900px) { .problem { margin-top: -1.5rem; } }
</style>
