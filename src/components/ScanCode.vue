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
      ? 'The camera is blocked for this app. Allow it in the browser\'s site settings, or paste the key.'
      : 'The camera could not read a code here. Paste the key instead.'
  }
})
</script>

<template>
  <div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <template v-else>
      <video ref="video" playsinline muted aria-label="Camera"></video>
      <p>Point the camera at the code on the other device.</p>
    </template>
    <button type="button" @click="$emit('close')">Close the camera</button>
  </div>
</template>

<style scoped>
video { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 16px; background: var(--ink); }
p { margin: .75rem 0; }
.error { color: var(--pink-text); }
button { width: 100%; }
</style>
