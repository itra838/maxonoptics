'use client'
// "My plan": the targets a visitor saved for the night, with their framing, photos and notes. Kept
// on this device only (localStorage), in one document that also holds the plan's settings.
// SavedTarget is the shared shape: exports, share links, the night timeline and other tools read it.
import { isBodyId } from '@/lib/astronomy/bodies-tonight'
import { useSyncExternalStore } from 'react'
import type { TargetType } from '@/lib/astronomy/types'

export interface SavedMosaic {
  cols: number
  rows: number
  /** shared part of each frame, 0.05 to 0.5 */
  overlap: number
}

export interface SavedFrame {
  /** frame option: 'scope', 'binoculars' or 'lens-<mm>' */
  id: string
  label: string
  /** field, degrees */
  w: number
  h: number
  circular: boolean
  /** Moon and planets: the Barlow and the part of the sensor used (index in CROPS), when not the plain setup */
  barlow?: number
  crop?: number
}

/** One line of photos: `count` exposures of `sec` seconds through `filter`, for every panel. */
export interface Shots {
  filter: string
  sec: number
  count: number
}

export interface SavedTarget {
  uid: string
  /** the planner's id: 'M31', 'ngc:…', 'coord:…', 'star:…', 'jupiter'… */
  id: string
  name: string
  type: TargetType | null
  /** J2000, hours and degrees; null for what moves: the Moon, planets, comets and asteroids */
  ra: number | null
  dec: number | null
  mag: number | null
  /** longest and shortest side, arcminutes */
  size: [number, number] | null
  /** camera position angle, degrees north through east */
  pa: number
  frame: SavedFrame | null
  mosaic: SavedMosaic | null
  shots: Shots[]
  note: string
  /** comets and asteroids: the night the shown position is for; worked out each time, never stored */
  placedFor?: string
  /** set while showing the list with other gear than it was saved with; never stored */
  refit?: 'frame' | 'mosaic' | 'other-gear'
}

export interface PlanSettings {
  /** lowest useful altitude, degrees */
  minAlt: number
  order: 'best' | 'mine'
  /** minutes to slew, centre and focus between targets */
  changeoverMin: number
  /** seconds lost per photo: download, dithering, refocusing */
  gapSec: number
  darks: number
  flats: number
  /** leave out the hours the forecast calls cloudy */
  clouds: boolean
}

export interface NightPlanDoc {
  version: 1
  targets: SavedTarget[]
  settings: PlanSettings
}

export const PLAN_KEY = 'maxon.skyPlanner.plan.v1'
export const MAX_TARGETS = 30
export const MAX_SHOTS = 8
export const DEFAULT_SETTINGS: PlanSettings = { minAlt: 30, order: 'best', changeoverMin: 10, gapSec: 8, darks: 20, flats: 20, clouds: true }
export const EMPTY_PLAN: NightPlanDoc = { version: 1, targets: [], settings: DEFAULT_SETTINGS }

const TYPES: readonly TargetType[] = ['galaxy', 'emission', 'planetary', 'reflection', 'snr', 'open-cluster', 'globular', 'star-cloud', 'double-star', 'nebula', 'dark-nebula', 'planet', 'moon']

const num = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null)
// Control characters have no place in a name that ends up in a CSV or calendar file.
const text = (v: unknown, max: number): string =>
  typeof v === 'string'
    ? v
        .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
        .trim()
        .slice(0, max)
    : ''

let seq = 0
export const newUid = () => `t${Date.now().toString(36)}${(seq++).toString(36)}`

/** Check one saved or shared target; anything can be in a link, so every field is validated. */
export function cleanTarget(raw: unknown): SavedTarget | null {
  const r = raw as Partial<SavedTarget> | null
  if (!r || typeof r !== 'object') return null
  const id = text(r.id, 60).replace(/\n/g, ' ')
  const name = text(r.name, 80).replace(/\n/g, ' ')
  if (!id || !name) return null
  const moves = isBodyId(id)
  const ra = moves ? null : num(r.ra, 0, 24)
  const dec = moves ? null : num(r.dec, -90, 90)
  const f = r.frame
  const fw = num(f?.w, 1e-4, 180)
  const fh = num(f?.h, 1e-4, 180)
  const m = r.mosaic
  const cols = num(m?.cols, 1, 10)
  const rows = num(m?.rows, 1, 10)
  const size = Array.isArray(r.size) ? [num(r.size[0], 0, 21600), num(r.size[1], 0, 21600)] : null
  return {
    uid: text(r.uid, 30) || newUid(),
    id,
    name,
    type: TYPES.includes(r.type as TargetType) ? (r.type as TargetType) : null,
    ra: ra != null && dec != null ? ra % 24 : null,
    dec: ra != null ? dec : null,
    mag: num(r.mag, -30, 40),
    size: size && size[0] != null && size[1] != null ? [size[0], size[1]] : null,
    pa: (num(r.pa, 0, 360) ?? 0) % 360,
    frame: f && fw && fh ? { id: text(f.id, 20), label: text(f.label, 60), w: fw, h: fh, circular: f.circular === true, ...(num(f.barlow, 1, 10) && f.barlow !== 1 ? { barlow: f.barlow } : {}), ...(num(f.crop, 0, 20) != null ? { crop: Math.round(f.crop!) } : {}) } : null,
    mosaic: cols && rows && cols * rows > 1 ? { cols: Math.round(cols), rows: Math.round(rows), overlap: num(m?.overlap, 0.05, 0.5) ?? 0.15 } : null,
    shots: (Array.isArray(r.shots) ? r.shots : []).slice(0, MAX_SHOTS).flatMap((s: Partial<Shots> | null) => {
      const sec = num(s?.sec, 0.001, 7200)
      const count = num(s?.count, 1, 10000)
      return sec && count ? [{ filter: text(s?.filter, 20).replace(/\n/g, ' '), sec, count: Math.round(count) }] : []
    }),
    note: text(r.note, 500),
  }
}

export function cleanTargets(raw: unknown): SavedTarget[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  return raw
    .slice(0, MAX_TARGETS)
    .map(cleanTarget)
    .filter((t): t is SavedTarget => !!t)
    .map((t) => {
      const u = seen.has(t.uid) ? { ...t, uid: newUid() } : t
      seen.add(u.uid)
      return u
    })
}

export function parsePlan(raw: string | null): NightPlanDoc {
  if (!raw) return EMPTY_PLAN
  try {
    const d = JSON.parse(raw) as Partial<NightPlanDoc>
    if (d?.version !== 1) return EMPTY_PLAN
    const s = (d.settings ?? {}) as Partial<PlanSettings>
    const D = DEFAULT_SETTINGS
    return {
      version: 1,
      targets: cleanTargets(d.targets),
      settings: {
        minAlt: num(s.minAlt, 0, 80) ?? D.minAlt,
        order: s.order === 'mine' ? 'mine' : 'best',
        changeoverMin: num(s.changeoverMin, 0, 60) ?? D.changeoverMin,
        gapSec: num(s.gapSec, 0, 300) ?? D.gapSec,
        darks: num(s.darks, 0, 500) ?? D.darks,
        flats: num(s.flats, 0, 500) ?? D.flats,
        clouds: s.clouds !== false,
      },
    }
  } catch {
    return EMPTY_PLAN
  }
}

// ── Store ────────────────────────────────────────────────────────────────────────────────────

const listeners = new Set<() => void>()
let cacheRaw: string | null | undefined
let cacheVal: NightPlanDoc = EMPTY_PLAN
/** In-memory copy for browsers where localStorage is blocked. */
let memoryRaw: string | null = null

function snapshot(): NightPlanDoc {
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(PLAN_KEY)
  } catch {}
  raw ??= memoryRaw
  if (raw !== cacheRaw) {
    cacheRaw = raw
    cacheVal = parsePlan(raw)
  }
  return cacheVal
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  const onStorage = (e: StorageEvent) => {
    if (e.key === PLAN_KEY || e.key === null) cb()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', onStorage)
  }
}

function write(doc: NightPlanDoc) {
  const raw = JSON.stringify(doc)
  memoryRaw = raw
  try {
    window.localStorage.setItem(PLAN_KEY, raw)
  } catch {
    // Full or blocked: the plan still works until the page is closed.
  }
  for (const l of listeners) l()
}

export const useNightPlan = (): NightPlanDoc => useSyncExternalStore(subscribe, snapshot, () => EMPTY_PLAN)

/** Add a target, or replace the one with the same uid. False when the list is full. */
export function saveTarget(t: SavedTarget): boolean {
  const doc = snapshot()
  const i = doc.targets.findIndex((x) => x.uid === t.uid)
  if (i < 0 && doc.targets.length >= MAX_TARGETS) return false
  write({ ...doc, targets: i < 0 ? [...doc.targets, t] : doc.targets.map((x) => (x.uid === t.uid ? t : x)) })
  return true
}
export function patchTarget(uid: string, patch: Partial<Omit<SavedTarget, 'uid'>>) {
  const doc = snapshot()
  write({ ...doc, targets: doc.targets.map((x) => (x.uid === uid ? { ...x, ...patch } : x)) })
}
export function removeTarget(uid: string) {
  const doc = snapshot()
  write({ ...doc, targets: doc.targets.filter((x) => x.uid !== uid) })
}
export function moveTarget(uid: string, by: -1 | 1) {
  const doc = snapshot()
  const list = [...doc.targets]
  const i = list.findIndex((x) => x.uid === uid)
  const j = i + by
  if (i < 0 || j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j], list[i]]
  write({ ...doc, targets: list })
}
/** Empty the list and hand back what was on it, as saved, so it can be put back with setTargets. */
export function clearTargets(): SavedTarget[] {
  const { targets } = snapshot()
  setTargets([])
  return targets
}
export function setTargets(targets: SavedTarget[]) {
  write({ ...snapshot(), targets: cleanTargets(targets) })
}
export function patchSettings(patch: Partial<PlanSettings>) {
  const doc = snapshot()
  write({ ...doc, settings: { ...doc.settings, ...patch } })
}

// ── Share links ──────────────────────────────────────────────────────────────────────────────
// The plan travels after the # of the address, which browsers never send to a server.

export function encodePlanLink(targets: readonly SavedTarget[]): string {
  const round = (n: number, d: number) => Number(n.toFixed(d))
  const slim = targets.map((t) => ({
    ...t,
    uid: undefined,
    refit: undefined,
    ra: t.ra == null ? null : round(t.ra, 6),
    dec: t.dec == null ? null : round(t.dec, 5),
    frame: t.frame && { ...t.frame, w: round(t.frame.w, 5), h: round(t.frame.h, 5) },
  }))
  const bytes = new TextEncoder().encode(JSON.stringify(slim))
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return `plan=${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
}

/** Targets in a link's hash, or null when it holds no plan. */
export function decodePlanLink(hash: string): SavedTarget[] | null {
  const m = /(?:^#?|&)plan=([\w-]+)/.exec(hash)
  if (!m || m[1].length > 60000) return null
  try {
    const bin = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))
    const list = cleanTargets(JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))))
    return list.length ? list : null
  } catch {
    return null
  }
}
