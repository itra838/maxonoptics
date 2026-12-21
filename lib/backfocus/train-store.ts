'use client'
// Browser-side state. Read with useSyncExternalStore, so the server and the first client render
// both show the default train and a train in the address is applied straight after hydration.
import { useSyncExternalStore } from 'react'
import { starterState, type TrainState } from './catalog'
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
  snap ??= decodeTrain(window.location.search) ?? SERVER
  return snap
}

function subscribe(cb: () => void) {
  // Arriving again inside the app: an address with a train wins over what was left in memory.
  if (listeners.size === 0 && snap) {
    const linked = decodeTrain(window.location.search)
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
  // The address follows the instrument, so a reload or bookmark keeps the train.
  clearTimeout(timer)
  timer = setTimeout(() => window.history.replaceState(null, '', `${window.location.pathname}?${encodeTrain(state)}`), 250)
}

export function dismissIssues() {
  snap = { ...read(), issues: [] }
  emit()
}

export const useTrain = (): Snapshot => useSyncExternalStore(subscribe, read, () => SERVER)

const RED_KEY = 'maxon.backfocus.red.v1'
let red: boolean | null = null
const redListeners = new Set<() => void>()
function readRed(): boolean {
  if (red === null) {
    try {
      red = window.localStorage.getItem(RED_KEY) === '1'
    } catch {
      red = false
    }
  }
  return red
}
export function setRed(on: boolean) {
  red = on
  try {
    window.localStorage.setItem(RED_KEY, on ? '1' : '0')
  } catch {
    // Private browsing: the mode still works for this visit.
  }
  redListeners.forEach((l) => l())
}
const subscribeRed = (cb: () => void) => {
  redListeners.add(cb)
  return () => {
    redListeners.delete(cb)
  }
}
export const useRed = () => useSyncExternalStore(subscribeRed, readRed, () => false)

const never = () => () => {}
/** Page address without its query. Empty while rendering on the server. */
export const usePageUrl = () => useSyncExternalStore(never, () => window.location.origin + window.location.pathname, () => '')
const localDate = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const useToday = () => useSyncExternalStore(never, localDate, () => '')
