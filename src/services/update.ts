import { ref } from 'vue'

/** A newer version is on the device and waits to take over. */
export const updateReady = ref(false)
let registration: ServiceWorkerRegistration | undefined

export async function installOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  try {
    const reg = registration = await navigator.serviceWorker.register('./sw.js')
    updateReady.value = !!reg.waiting
    const watch = () => {
      const worker = reg.installing
      // Without an active version this is the first install, which needs no update message.
      worker?.addEventListener('statechange', () => { if (worker.state === 'installed' && reg.active) updateReady.value = true })
    }
    watch()
    reg.addEventListener('updatefound', watch)
    // An installed app is often resumed instead of opened, and then the browser does not check by itself.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}) })
  } catch { /* The app still works online. */ }
}

/** Switches to the new version and reloads this page. Only call it when nothing is in progress. */
export function applyUpdate() {
  const reload = () => location.reload()
  // Another tab may have switched already.
  if (!registration?.waiting) return reload()
  navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true })
  registration.waiting.postMessage('activate')
}
