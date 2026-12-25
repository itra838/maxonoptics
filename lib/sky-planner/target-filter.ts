// Narrowing and ordering the target lists: by constellation, catalogue, size, surface brightness, hours
// up, distance from the Moon and how it fits the visitor's frame. Pure, so the lists and tests share it.
import { CATALOGUES, numberIn, type CatalogueId } from '@/lib/astronomy/openngc'
import type { ScoredTarget } from '@/lib/astronomy/scoring'
import { CONSTELLATION_FACTS } from '@/lib/astronomy/sky-index'

export interface TargetFilter {
  /** constellation abbreviation, or '' for all */
  con: string
  cat: CatalogueId | ''
  size: '' | 's' | 'm' | 'l' | 'xl'
  /** faintest mean surface brightness, mag per square arcsecond; 0 = any */
  sb: number
  /** fewest hours above 30° in the dark */
  hours: number
  /** degrees from the Moon */
  moon: number
  fit: '' | 'fits' | 'fills' | 'mosaic'
}
export const NO_FILTER: TargetFilter = { con: '', cat: '', size: '', sb: 0, hours: 0, moon: 0, fit: '' }
export const isFiltered = (f: TargetFilter) => (Object.keys(NO_FILTER) as (keyof TargetFilter)[]).filter((k) => f[k] !== NO_FILTER[k]).length

export const SIZES = [
  { id: 's', label: 'Under 5′', min: 0, max: 5 },
  { id: 'm', label: '5′ to 30′', min: 5, max: 30 },
  { id: 'l', label: '30′ to 2°', min: 30, max: 120 },
  { id: 'xl', label: 'Over 2°', min: 120, max: Infinity },
] as const
export const SURFACE = [20, 21, 22, 23, 24] as const
export const HOURS = [1, 2, 4, 6] as const
export const MOON = [30, 60, 90] as const
export const FITS = [
  { id: 'fits', label: 'Fits in my frame' },
  { id: 'fills', label: 'Fills a quarter or more' },
  { id: 'mosaic', label: 'Bigger: needs a mosaic' },
] as const
export { CATALOGUES }

export const SORTS = [
  { id: 'score', label: 'Best for you' },
  { id: 'alt', label: 'Highest now' },
  { id: 'time', label: 'Best time' },
  { id: 'hours', label: 'Hours up' },
  { id: 'mag', label: 'Brightest' },
  { id: 'sb', label: 'Surface brightness' },
  { id: 'size', label: 'Largest' },
  { id: 'moon', label: 'Furthest from Moon' },
  { id: 'name', label: 'Name' },
] as const
export type SortId = (typeof SORTS)[number]['id']

const SPREAD = new Set(['galaxy', 'emission', 'planetary', 'reflection', 'snr', 'nebula', 'globular'])

/** Average brightness of a glowing object's own area, mag per square arcsecond; null where it can't be told. */
export function surfaceBrightness(t: Pick<ScoredTarget, 'type' | 'mag' | 'magKnown' | 'sizeKnown' | 'sizeArcmin'>): number | null {
  if (!SPREAD.has(t.type) || t.magKnown === false || t.sizeKnown === false) return null
  const area = (Math.PI / 4) * t.sizeArcmin[0] * t.sizeArcmin[1] * 3600
  return area > 0 ? t.mag + 2.5 * Math.log10(area) : null
}

export type Frame = { w: number; h: number; circular: boolean } | null

/** Share of the frame a target takes up along its tighter side: 1 = edge to edge. The camera may be turned. */
function fill(t: Pick<ScoredTarget, 'sizeArcmin'>, f: NonNullable<Frame>): number {
  const [a, b] = t.sizeArcmin
  return Math.max(a / 60 / Math.max(f.w, f.h), b / 60 / Math.min(f.w, f.h))
}

export function matches(t: ScoredTarget, f: TargetFilter, frame: Frame): boolean {
  if (f.con && t.constellation !== f.con) return false
  if (f.cat && !numberIn(t.id, f.cat)) return false
  if (f.size) {
    const s = SIZES.find((x) => x.id === f.size)!
    if (t.sizeKnown === false || t.sizeArcmin[0] < s.min || t.sizeArcmin[0] >= s.max) return false
  }
  if (f.sb) {
    const sb = surfaceBrightness(t)
    if (sb == null || sb > f.sb) return false
  }
  if (f.hours && t.hoursUp < f.hours) return false
  if (f.moon && (t.type === 'moon' || t.moonSepDeg < f.moon)) return false
  if (f.fit && frame) {
    if (t.sizeKnown === false) return false
    const x = fill(t, frame)
    if (f.fit === 'fits' ? x > 0.95 : f.fit === 'fills' ? x < 0.25 || x > 0.95 : x <= 0.95) return false
  }
  return true
}

/** Sorted copy; what can't be told goes last. */
export function sortTargets<T extends ScoredTarget>(list: readonly T[], by: SortId): T[] {
  if (by === 'name') return [...list].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
  const key: Record<Exclude<SortId, 'name'>, (t: T) => number | null> = {
    score: (t) => -t.score,
    alt: (t) => -t.altNow,
    // Only a time when it is up in the dark.
    time: (t) => (t.maxAlt > 0 ? t.bestTime.getTime() : null),
    hours: (t) => -t.hoursUp,
    mag: (t) => (t.magKnown === false ? null : t.mag),
    sb: surfaceBrightness,
    size: (t) => (t.sizeKnown === false ? null : -t.sizeArcmin[0]),
    moon: (t) => (t.type === 'moon' ? null : -t.moonSepDeg),
  }
  return list
    .map((t) => ({ t, k: key[by](t) ?? Infinity }))
    .sort((a, b) => (a.k === b.k ? b.t.score - a.t.score : a.k - b.k))
    .map((x) => x.t)
}

/** Constellations that hold any of these targets, by full name. */
export function constellationsOf(targets: readonly ScoredTarget[]): { id: string; name: string }[] {
  const ids = new Set(targets.map((t) => t.constellation).filter((c): c is string => !!c))
  return [...ids].map((id) => ({ id, name: CONSTELLATION_FACTS.get(id)?.name ?? id })).sort((a, b) => a.name.localeCompare(b.name))
}
