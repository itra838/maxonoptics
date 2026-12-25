'use client'
// Which parts of Sky Explorer a visitor wants to see. Every optional part has one line here and asks
// useFeature(id) before it draws its button, panel or map layer. Hidden parts keep their saved data.
// The choice is remembered on this device; only what was hidden is stored, so new parts start visible.
import { useSyncExternalStore } from 'react'

export type FeatureGroup = 'Planning' | 'Framing' | 'Sky map' | 'Photography' | 'At the telescope' | 'Sun, planets and visitors'

export interface FeatureInfo {
  id: string
  group: FeatureGroup
  /** what the visitor sees in the list */
  label: string
  /** one short line: what it is for */
  hint: string
}

export const FEATURES: readonly FeatureInfo[] = [
  { id: 'my-list', group: 'Planning', label: 'My list', hint: 'Save targets and plan the whole night' },
  { id: 'mosaic', group: 'Framing', label: 'Mosaics', hint: 'Several panels for targets bigger than the frame' },
]

const KEY = 'maxon.skyPlanner.hidden.v1'
const NONE: ReadonlySet<string> = new Set()
const listeners = new Set<() => void>()
let cacheRaw: string | null | undefined
let cacheVal = NONE
let memoryRaw: string | null = null

export function parseHidden(raw: string | null): ReadonlySet<string> {
  try {
    const list: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? new Set(list.filter((x): x is string => typeof x === 'string').slice(0, 200)) : NONE
  } catch {
    return NONE
  }
}
function snapshot(): ReadonlySet<string> {
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(KEY)
  } catch {}
  raw ??= memoryRaw
  if (raw !== cacheRaw) {
    cacheRaw = raw
    cacheVal = parseHidden(raw)
  }
  return cacheVal
}
function subscribe(cb: () => void) {
  listeners.add(cb)
  window.addEventListener('storage', cb)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', cb)
  }
}

export const useHiddenFeatures = () => useSyncExternalStore(subscribe, snapshot, () => NONE)
/** True unless the visitor hid this part. */
export const useFeature = (id: string) => !useHiddenFeatures().has(id)

export function setHiddenFeatures(ids: Iterable<string>) {
  const raw = JSON.stringify([...ids])
  memoryRaw = raw
  try {
    window.localStorage.setItem(KEY, raw)
  } catch {}
  for (const l of listeners) l()
}
