// The session builder's sums: how long the planned photos take, how much disk space they need, and
// which darks and flats go with them.
import type { Hardware } from '@/lib/astronomy/types'
import type { PlanSettings, SavedTarget } from './target-list'

export const panelCount = (t: Pick<SavedTarget, 'mosaic'>) => (t.mosaic ? t.mosaic.cols * t.mosaic.rows : 1)

/** The "filter" of a line of planet videos: `count` clips of `sec` seconds. They need no darks or flats, and their size depends on the frame rate. */
export const VIDEO = 'Video'

export interface TargetSession {
  photos: number
  /** of these, video clips */
  clips: number
  /** light collected, seconds (all panels) */
  lightSec: number
  /** light plus the time lost between photos, seconds */
  totalSec: number
}

export function targetSession(t: Pick<SavedTarget, 'mosaic' | 'shots'>, s: Pick<PlanSettings, 'gapSec'>): TargetSession {
  const n = panelCount(t)
  let photos = 0
  let clips = 0
  let lightSec = 0
  for (const x of t.shots) {
    photos += x.count * n
    if (x.filter === VIDEO) clips += x.count * n
    lightSec += x.count * x.sec * n
  }
  return { photos, clips, lightSec, totalSec: lightSec + photos * s.gapSec }
}

/** A filter's name to print, or nothing when there is none in the way. */
export const filterName = (f: string) => (f === 'None' ? '' : f)

/** Hours to reserve in the night, or null when no photos are planned yet. */
export const wantHours = (t: Pick<SavedTarget, 'mosaic' | 'shots'>, s: Pick<PlanSettings, 'gapSec'>): number | null => {
  const { totalSec } = targetSession(t, s)
  return totalSec > 0 ? totalSec / 3600 : null
}

/** One uncompressed 16-bit photo, bytes: two per pixel. Colour cameras save raw, so the same. */
export const photoBytes = (h: Hardware): number | null =>
  h.mode === 'imaging' && h.sensorWidthPx > 0 ? h.sensorWidthPx * h.sensorHeightPx * 2 : null

export interface SessionTotals extends TargetSession {
  /** one set per exposure length used */
  darkSets: { sec: number; count: number }[]
  /** one set per filter used */
  flatSets: { filter: string; count: number }[]
  darkSec: number
  calibrationPhotos: number
  /** lights, darks and flats; null without a camera */
  bytes: number | null
}

export function sessionTotals(targets: readonly SavedTarget[], s: PlanSettings, h: Hardware): SessionTotals {
  const sum = { photos: 0, clips: 0, lightSec: 0, totalSec: 0 }
  const secs = new Set<number>()
  const filters = new Set<string>()
  for (const t of targets) {
    const x = targetSession(t, s)
    sum.photos += x.photos
    sum.clips += x.clips
    sum.lightSec += x.lightSec
    sum.totalSec += x.totalSec
    for (const l of t.shots) {
      if (l.filter === VIDEO) continue
      secs.add(l.sec)
      filters.add(l.filter)
    }
  }
  const darkSets = s.darks ? [...secs].sort((a, b) => a - b).map((sec) => ({ sec, count: s.darks })) : []
  const flatSets = s.flats ? [...filters].map((filter) => ({ filter, count: s.flats })) : []
  const calibrationPhotos = darkSets.length * s.darks + flatSets.length * s.flats
  const each = photoBytes(h)
  return {
    ...sum,
    darkSets,
    flatSets,
    darkSec: darkSets.reduce((a, d) => a + d.sec * d.count, 0),
    calibrationPhotos,
    bytes: each == null ? null : each * (sum.photos - sum.clips + calibrationPhotos),
  }
}

export function fmtBytes(b: number): string {
  if (b >= 1e12) return `${(b / 1e12).toFixed(1)} TB`
  if (b >= 1e9) return `${(b / 1e9).toFixed(b >= 1e10 ? 0 : 1)} GB`
  return `${Math.max(1, Math.round(b / 1e6))} MB`
}

export function fmtDuration(sec: number): string {
  const m = Math.round(sec / 60)
  if (m < 1) return `${Math.round(sec)} s`
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`
}
