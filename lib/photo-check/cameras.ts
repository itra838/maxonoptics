'use client'
// Camera tests are kept in this browser, so the sky check and the other tools can use them.
// Shape, under CAMERAS_KEY: { version: 1, cameras: SavedCamera[] }, newest first.
import { useSyncExternalStore } from 'react'

export const CAMERAS_KEY = 'maxon.cameraTests.v1'
export interface SavedCamera {
  camera: string
  /** Gain or ISO setting, null when unknown */
  gain: number | null
  /** Electrons per count */
  ePerAdu: number
  readNoiseE: number
  fullWellE: number
  offsetAdu: number
  /** Day of the test, YYYY-MM-DD */
  tested: string
}
const NONE: SavedCamera[] = []
const MAX = 60

export function parseCameras(raw: string | null): SavedCamera[] {
  try {
    const v = JSON.parse(raw ?? '') as { version?: number; cameras?: unknown }
    if (v?.version !== 1 || !Array.isArray(v.cameras)) return NONE
    const good = (n: unknown, zero = false): n is number => typeof n === 'number' && Number.isFinite(n) && (zero ? n >= 0 : n > 0)
    return (v.cameras as Partial<SavedCamera>[]).flatMap((c) =>
      c && typeof c.camera === 'string' && good(c.ePerAdu) && good(c.readNoiseE) && good(c.fullWellE) && good(c.offsetAdu, true) && typeof c.tested === 'string'
        ? [{ camera: c.camera.slice(0, 60), gain: good(c.gain, true) ? c.gain : null, ePerAdu: c.ePerAdu, readNoiseE: c.readNoiseE, fullWellE: c.fullWellE, offsetAdu: c.offsetAdu, tested: c.tested.slice(0, 10) }] : []).slice(0, MAX)
  } catch {
    return NONE
  }
}
export const sameCamera = (a: Pick<SavedCamera, 'camera' | 'gain'>, b: Pick<SavedCamera, 'camera' | 'gain'>) => a.camera.toLowerCase() === b.camera.toLowerCase() && a.gain === b.gain
/** A new test of the same camera at the same gain replaces the old one. */
export const withCamera = (list: SavedCamera[], c: SavedCamera) => [c, ...list.filter((x) => !sameCamera(x, c))].slice(0, MAX)

const listeners = new Set<() => void>()
let raw: string | null | undefined
let snap: SavedCamera[] = NONE
let blocked = false
function read(): SavedCamera[] {
  if (blocked) return snap
  try {
    const now = window.localStorage.getItem(CAMERAS_KEY)
    if (now !== raw) {
      raw = now
      snap = parseCameras(now)
    }
  } catch {
    blocked = true
  }
  return snap
}
function write(next: SavedCamera[]): boolean {
  snap = next
  try {
    raw = JSON.stringify({ version: 1, cameras: next })
    window.localStorage.setItem(CAMERAS_KEY, raw)
    blocked = false
  } catch {
    blocked = true
  }
  listeners.forEach((l) => l())
  return !blocked
}
const subscribe = (cb: () => void) => {
  const other = (e: StorageEvent) => { if (e.key === CAMERAS_KEY || e.key === null) cb() }
  listeners.add(cb)
  window.addEventListener('storage', other)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', other)
  }
}
export const useCameras = () => useSyncExternalStore(subscribe, read, () => NONE)
export const saveCamera = (c: SavedCamera) => write(withCamera(read(), c))
export const removeCamera = (c: SavedCamera) => write(read().filter((x) => !sameCamera(x, c)))
