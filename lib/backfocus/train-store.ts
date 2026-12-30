'use client'
// Browser-side state. Read with useSyncExternalStore, so the server and the first client render
// both show the default train and a train in the address is applied straight after hydration.
import { useSyncExternalStore } from 'react'
import { starterState, type TrainState } from './catalog'
import { fullAddress, showAddress } from '@/lib/suite/private-address'
import { decodeTrain, encodeTrain } from './permalink'

interface Snapshot {
  state: TrainState
  /** Problems found while restoring a link */
  issues: string[]
}

const SERVER: Snapshot = { state: starterState('color'), issues: [] }
let snap: Snapshot | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function read(): Snapshot {
  snap ??= decodeTrain(fullAddress().search) ?? SERVER
  return snap
}

function subscribe(cb: () => void) {
  // Arriving again inside the app: an address with a train wins over what was left in memory.
  if (listeners.size === 0 && snap) {
    const linked = decodeTrain(fullAddress().search)
    if (linked && encodeTrain(linked.state) !== encodeTrain(snap.state)) {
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

export function updateTrain(fn: (s: TrainState) => TrainState) {
  const now = read()
  const state = fn(now.state)
  if (state === now.state) return
  snap = { state, issues: now.issues }
  emit()
  // The address follows the instrument, so a reload or bookmark keeps the train. Notes stay out of it, in this tab.
  clearTimeout(timer)
  timer = setTimeout(() => showAddress({ path: window.location.pathname, search: `?${encodeTrain(state)}`, hash: '' }), 250)
}

export function dismissIssues() {
  snap = { ...read(), issues: [] }
  emit()
}

export const useTrain = (): Snapshot => useSyncExternalStore(subscribe, read, () => SERVER)

const never = () => () => {}
/** Page address without its query. Empty while rendering on the server. */
export const usePageUrl = () => useSyncExternalStore(never, () => window.location.origin + window.location.pathname, () => '')
const localDate = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const useToday = () => useSyncExternalStore(never, localDate, () => '')
