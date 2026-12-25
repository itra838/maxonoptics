'use client'
// The visitor's telescopes and observing places. The profile holds the ones in use; this keeps them all,
// so switching takes one press. Also the backup file that moves everything to another device.
import type { Hardware, PlannerLocation, PlannerProfile } from '@/lib/astronomy/types'
import { deviceStore } from './device-store'
import { parseProfile } from './profile-store'
import { newUid } from './target-list'

export interface SavedGear {
  uid: string
  name: string
  hardware: Hardware
}
export interface SavedPlace {
  uid: string
  name: string
  location: PlannerLocation
}
export interface Setups {
  gear: SavedGear[]
  places: SavedPlace[]
}

export const SETUPS_KEY = 'maxon.skyPlanner.setups.v1'
export const MAX_SETUPS = 20
const EMPTY: Setups = { gear: [], places: [] }

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '')
const DARK: PlannerLocation = { label: 'x', lat: 0, lon: 0, timezone: 'UTC', bortle: 4, bortleSource: 'user' }
const BARE = { mode: 'naked-eye', consideringFirstScope: true, telescopeId: null, apertureMm: 0, focalLengthMm: 0, eyepieceId: null, eyepieceFocalMm: 0, eyepieceAfovDeg: 0, cameraId: null, pixelUm: 0, sensorWidthPx: 0, sensorHeightPx: 0, label: '' } as Hardware
/** The profile's own checks decide what counts as a usable place or telescope. */
const check = (location: unknown, hardware: unknown): PlannerProfile | null => parseProfile(JSON.stringify({ version: 1, location, hardware, viewingTime: null }))

export function parseSetups(raw: unknown): Setups {
  const r = raw as { version?: number; gear?: unknown; places?: unknown } | null
  if (r?.version !== 1) return EMPTY
  return {
    gear: (Array.isArray(r.gear) ? r.gear : []).slice(0, MAX_SETUPS).flatMap((g: Partial<SavedGear> | null) => {
      const p = check(DARK, g?.hardware)
      return p ? [{ uid: text(g!.uid, 30) || newUid(), name: text(g!.name, 60) || p.hardware.label, hardware: p.hardware }] : []
    }),
    places: (Array.isArray(r.places) ? r.places : []).slice(0, MAX_SETUPS).flatMap((l: Partial<SavedPlace> | null) => {
      const p = check(l?.location, BARE)
      return p ? [{ uid: text(l!.uid, 30) || newUid(), name: text(l!.name, 60) || p.location.label, location: p.location }] : []
    }),
  }
}

const store = deviceStore<Setups>(SETUPS_KEY, parseSetups, EMPTY)
export const useSetups = store.use
const write = (s: Setups) => store.set({ version: 1, ...s } as never)

export const sameGear = (a: Hardware, b: Hardware) =>
  a.mode === b.mode && a.apertureMm === b.apertureMm && a.focalLengthMm === b.focalLengthMm && a.telescopeId === b.telescopeId &&
  a.eyepieceId === b.eyepieceId && a.cameraId === b.cameraId && a.pixelUm === b.pixelUm && a.sensorWidthPx === b.sensorWidthPx && a.sensorHeightPx === b.sensorHeightPx
/** The same spot, give or take a kilometer. */
export const samePlace = (a: Pick<PlannerLocation, 'lat' | 'lon'>, b: Pick<PlannerLocation, 'lat' | 'lon'>) => Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lon - b.lon) < 0.01

/** A place known only by its coordinates, as the map and the device's own location give it. */
export const unnamed = (label: string) => /^-?[\d.]+°, -?[\d.]+°$/.test(label)

/**
 * The list with this profile's telescope and place in it. A known place takes over its new horizon and
 * sky; names the visitor gave stay, unless the place got a new one just now.
 */
export function withProfile(s: Setups, p: PlannerProfile): Setups {
  const g = s.gear.find((x) => sameGear(x.hardware, p.hardware))
  const l = s.places.find((x) => samePlace(x.location, p.location))
  const name = l && unnamed(p.location.label) ? l.name : p.location.label
  return {
    gear: g ? s.gear.map((x) => (x === g ? { ...x, hardware: { ...p.hardware, label: x.name } } : x)) : [...s.gear, { uid: newUid(), name: p.hardware.label, hardware: p.hardware }].slice(-MAX_SETUPS),
    places: l ? s.places.map((x) => (x === l ? { ...x, name, location: { ...p.location, label: name } } : x)) : [...s.places, { uid: newUid(), name: p.location.label, location: p.location }].slice(-MAX_SETUPS),
  }
}
/** Remember what the profile holds now, before and after every switch or edit. Gives it back with the saved names. */
export function rememberProfile(p: PlannerProfile): PlannerProfile {
  const s = withProfile(store.get(), p)
  write(s)
  return {
    ...p,
    hardware: s.gear.find((x) => sameGear(x.hardware, p.hardware))?.hardware ?? p.hardware,
    location: s.places.find((x) => samePlace(x.location, p.location))?.location ?? p.location,
  }
}
export const renameSetup = (kind: keyof Setups, uid: string, name: string) => {
  const s = store.get()
  const n = text(name, 60)
  if (!n) return
  write({
    gear: s.gear.map((x) => (kind === 'gear' && x.uid === uid ? { ...x, name: n, hardware: { ...x.hardware, label: n } } : x)),
    places: s.places.map((x) => (kind === 'places' && x.uid === uid ? { ...x, name: n, location: { ...x.location, label: n } } : x)),
  })
}
export const removeSetup = (kind: keyof Setups, uid: string) => {
  const s = store.get()
  write({ ...s, [kind]: (s[kind] as { uid: string }[]).filter((x) => x.uid !== uid) })
}

// ── Backup file ──────────────────────────────────────────────────────────────────────────────

/** Everything the free tools keep on a device. The store's cart is not part of it. */
const OURS = /^maxon\.(skyPlanner|cameraTests|photoCheck|backfocus|powerCheck|weatherScorecard|suggestions)\.[\w.]{1,40}$/
const APP = 'MaxonOptics tools backup'
export const MAX_BACKUP = 5_000_000

export function makeBackup(storage: Pick<Storage, 'length' | 'key' | 'getItem'>, now: Date): string {
  const saved: Record<string, unknown> = {}
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i)
    if (!k || !OURS.test(k)) continue
    const v = storage.getItem(k)
    if (v == null) continue
    try {
      saved[k] = JSON.parse(v)
    } catch {
      saved[k] = { plain: v }
    }
  }
  return JSON.stringify({ app: APP, version: 1, made: now.toISOString(), saved }, null, 1)
}

/** What a backup file holds, ready to store, or null when it isn't one of ours. */
export function readBackup(file: string): { made: Date | null; entries: [string, string][] } | null {
  if (file.length > MAX_BACKUP) return null
  try {
    const d = JSON.parse(file) as { app?: string; version?: number; made?: string; saved?: Record<string, unknown> }
    if (d?.app !== APP || d.version !== 1 || !d.saved || typeof d.saved !== 'object') return null
    const entries = Object.entries(d.saved).flatMap(([k, v]): [string, string][] => {
      if (!OURS.test(k)) return []
      const plain = (v as { plain?: unknown } | null)?.plain
      return [[k, typeof plain === 'string' && Object.keys(v as object).length === 1 ? plain : JSON.stringify(v)]]
    })
    const made = new Date(d.made ?? '')
    return entries.length ? { made: Number.isNaN(made.getTime()) ? null : made, entries } : null
  } catch {
    return null
  }
}
