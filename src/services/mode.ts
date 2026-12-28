import { ref } from 'vue'
import { installPieces } from '../components/pieces'

/** 'auto' follows the phone or computer. */
export type Mode = 'auto' | 'light' | 'dark'

/** index.html reads the same key, to have the right colours before the first paint. */
const KEY = 'imchess-mode'
const system = matchMedia('(prefers-color-scheme: dark)')

function stored(): Mode {
  try {
    const value = localStorage.getItem(KEY)
    if (value === 'light' || value === 'dark') return value
  } catch { /* Storage blocked: follow the device. */ }
  return 'auto'
}

export const mode = ref<Mode>(stored())
export const isDark = ref(false)

function apply() {
  isDark.value = mode.value === 'auto' ? system.matches : mode.value === 'dark'
  document.documentElement.dataset.mode = isDark.value ? 'dark' : 'light'
  // The board's pieces are images, so they are drawn again in the colour of this mode.
  installPieces()
}

export function setMode(value: Mode) {
  mode.value = value
  try { localStorage.setItem(KEY, value) } catch { /* Only means choosing again next time. */ }
  apply()
}

export function installMode() {
  system.addEventListener('change', apply)
  apply()
}
