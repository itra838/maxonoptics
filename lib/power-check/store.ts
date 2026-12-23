'use client'
// Browser-side state, read with useSyncExternalStore: the server and the first client render show the
// example, and a battery in the address is applied straight after hydration.
import { useSyncExternalStore } from 'react'
import { DEFAULT_STATE, decodeState, encodeState, type PowerState } from './state'

let snap: PowerState | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const read = (): PowerState => (snap ??= decodeState(window.location.search) ?? DEFAULT_STATE)

function subscribe(cb: () => void) {
  // Arriving again inside the app: an address with a battery wins over what was left in memory.
  if (listeners.size === 0 && snap) {
    const linked = decodeState(window.location.search)
    if (linked && encodeState(linked) !== encodeState(snap)) {
      snap = linked
      queueMicrotask(emit)
    }
  }
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
    if (listeners.size === 0) clearTimeout(timer)
  }
}

export function updatePower(fn: (s: PowerState) => PowerState) {
  snap = fn(read())
  emit()
  clearTimeout(timer)
  timer = setTimeout(() => window.history.replaceState(null, '', `${window.location.pathname}?${encodeState(read())}`), 250)
}
export const patchPower = (p: Partial<PowerState>) => updatePower((s) => ({ ...s, ...p }))
export const usePower = () => useSyncExternalStore(subscribe, read, () => DEFAULT_STATE)
