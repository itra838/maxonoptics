'use client'
// localStorage-backed planner profile + night-vision preference, read with useSyncExternalStore so
// SSR renders a neutral shell and the client hydrates straight into onboarding or the dashboard.
import { useSyncExternalStore } from 'react'
import { isValidTimeZone } from '@/lib/astronomy/time'
import type { Hardware, PlannerProfile } from '@/lib/astronomy/types'

const PROFILE_KEY = 'maxon.skyPlanner.profile.v1'
const RED_KEY = 'maxon.skyPlanner.nightVision'

const listeners = new Set<() => void>()
function emit() {
  for (const l of listeners) l()
}
function subscribe(cb: () => void) {
  listeners.add(cb)
  const onStorage = (e: StorageEvent) => {
    if (e.key === PROFILE_KEY || e.key === RED_KEY) cb()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', onStorage)
  }
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function validHardware(h: unknown): h is Hardware {
  const x = h as Hardware
  return (
    !!x &&
    (x.mode === 'visual' || x.mode === 'imaging' || x.mode === 'naked-eye') &&
    isNum(x.apertureMm) &&
    isNum(x.focalLengthMm) &&
    isNum(x.eyepieceFocalMm) &&
    isNum(x.eyepieceAfovDeg) &&
    isNum(x.pixelUm) &&
    isNum(x.sensorWidthPx) &&
    isNum(x.sensorHeightPx) &&
    typeof x.label === 'string'
  )
}

export function parseProfile(raw: string | null): PlannerProfile | null {
  if (!raw) return null
  try {
    const p = JSON.parse(raw) as PlannerProfile
    const l = p?.location
    if (
      p?.version !== 1 ||
      !l ||
      !isNum(l.lat) ||
      !isNum(l.lon) ||
      Math.abs(l.lat) > 90 ||
      Math.abs(l.lon) > 180 ||
      typeof l.label !== 'string' ||
      typeof l.timezone !== 'string' ||
      !isValidTimeZone(l.timezone) ||
      !isNum(l.bortle) ||
      !validHardware(p.hardware)
    ) {
      return null
    }
    if (p.viewingTime !== null && (typeof p.viewingTime !== 'string' || Number.isNaN(Date.parse(p.viewingTime)))) {
      p.viewingTime = null
    }
    return p
  } catch {
    return null
  }
}

let cacheRaw: string | null | undefined
let cacheVal: PlannerProfile | null = null
/** In-memory copy for browsers where localStorage is blocked. */
let memoryRaw: string | null = null

function getProfileSnapshot(): PlannerProfile | null {
  const raw = read(PROFILE_KEY) ?? memoryRaw
  if (raw !== cacheRaw) {
    cacheRaw = raw
    cacheVal = parseProfile(raw)
  }
  return cacheVal
}

/** undefined while rendering on the server / before hydration; null when no saved profile. */
export function useProfile(): PlannerProfile | null | undefined {
  return useSyncExternalStore(subscribe, getProfileSnapshot, () => undefined)
}

export function saveProfile(p: PlannerProfile) {
  const raw = JSON.stringify({ ...p, updatedAt: new Date().toISOString() })
  memoryRaw = raw
  try {
    window.localStorage.setItem(PROFILE_KEY, raw)
  } catch {
    // Storage full or blocked (private mode): the session still works from memory.
  }
  emit()
}

export function useNightVision(): boolean {
  return useSyncExternalStore(subscribe, () => read(RED_KEY) === '1', () => false)
}

export function setNightVision(on: boolean) {
  try {
    window.localStorage.setItem(RED_KEY, on ? '1' : '0')
  } catch {
    /* ignore */
  }
  emit()
}
