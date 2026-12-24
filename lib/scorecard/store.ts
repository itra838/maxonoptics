'use client'
// The record lives in this browser only. Read with useSyncExternalStore, so other tabs stay in step.
import { useSyncExternalStore } from 'react'
import { parseProfile } from '@/lib/sky-planner/profile-store'
import type { Place, Session } from './engine'
import { EMPTY, keyOf, merge, parseRecord, readPlace, type Kept, type RecordData } from './record'

const KEY = 'maxon.weatherScorecard.v1'
const PROFILE = 'maxon.skyPlanner.profile.v1'
const listeners = new Set<() => void>()
let raw: string | null | undefined
let snap: RecordData = EMPTY
let blocked = false

/** The first visit starts at the place set in Sky Explorer, if there is one. */
function start(): RecordData {
  const p = parseProfile(window.localStorage.getItem(PROFILE))
  return { ...EMPTY, place: p && readPlace(p.location) }
}
function read(): RecordData {
  if (blocked) return snap
  try {
    const now = window.localStorage.getItem(KEY)
    if (now !== raw) {
      raw = now
      snap = parseRecord(now) ?? start()
    }
  } catch {
    blocked = true
  }
  return snap
}
function subscribe(cb: () => void) {
  const other = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) cb()
  }
  listeners.add(cb)
  window.addEventListener('storage', other)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', other)
  }
}
/** False when the browser would not store it, so the page can say so. */
function write(next: RecordData): boolean {
  let ok = !blocked
  try {
    const s = JSON.stringify(next)
    window.localStorage.setItem(KEY, s)
    raw = s
    ok = true
  } catch {
    blocked = true
    ok = false
  }
  snap = next
  listeners.forEach((l) => l())
  return ok
}

/** Null while rendering on the server */
export const useRecord = (): RecordData | null => useSyncExternalStore<RecordData | null>(subscribe, read, () => null)
export const setPlace = (place: Place) => write({ ...read(), place: readPlace(place) })
export const saveSession = (s: Session) => write({ ...read(), sessions: merge(read().sessions, [s]) })
export const removeSession = (key: string) => write({ ...read(), sessions: read().sessions.filter((s) => keyOf(s) !== key) })
/** The first forecast seen for a night stays: it is the one the plan was made with. */
export function keepForecast(k: Kept) {
  const r = read()
  if (r.kept.some((x) => x.night === k.night && x.lat === k.lat && x.lon === k.lon)) return
  write({ ...r, kept: [...r.kept, k].slice(-60) })
}
/** Adds the nights of a saved copy. Returns how many it held, or null when the file is not one. */
export function loadCopy(content: string): number | null {
  const add = parseRecord(content)
  if (!add) return null
  const r = read()
  write({ ...r, place: r.place ?? add.place, sessions: merge(r.sessions, add.sessions) })
  return add.sessions.length
}
