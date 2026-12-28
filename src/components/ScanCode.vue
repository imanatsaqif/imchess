<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const emit = defineEmits<{ read: [text: string]; close: [] }>()

const video = ref<HTMLVideoElement>()
const error = ref('')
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
    error.value = (e as Error).name === 'NotAllowedError'
      ? 'The camera is blocked for this app. Allow it in the browser\'s site settings, or use a new key instead.'
      : 'The camera could not read a code here. You can use a new key instead.'
  }
})
</script>

<template>
  <p v-if="error" role="alert">{{ error }}</p>
  <div v-else class="camera"><video ref="video" playsinline muted aria-label="Camera"></video></div>
</template>

<style scoped>
.camera { position: relative; overflow: hidden; aspect-ratio: 1; border-radius: 16px; background: var(--track); }
.camera::after { content: ''; position: absolute; inset: 16%; border: 4px solid var(--best); border-radius: 16px; }
video { display: block; width: 100%; height: 100%; object-fit: cover; }
p { margin: 0; font-size: 1.0625rem; }
</style>
