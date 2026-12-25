// The full OpenNGC deep-sky database (about 12,400 NGC, IC and addendum objects), loaded on demand
// from /data/openngc.json so it stays out of the page bundle. Mattia Verga, CC BY-SA 4.0.
import type { DeepSkyObject, DsoType } from './types'

export type NgcKind =
  | 'galaxy'
  | 'galaxy-pair'
  | 'galaxy-trio'
  | 'galaxy-group'
  | 'open-cluster'
  | 'globular'
  | 'planetary'
  | 'emission'
  | 'cluster-nebula'
  | 'nebula'
  | 'reflection'
  | 'snr'
  | 'association'
  | 'double-star'
  | 'dark'

export const NGC_LABEL: Record<NgcKind, string> = {
  galaxy: 'Galaxy',
  'galaxy-pair': 'Galaxy pair',
  'galaxy-trio': 'Galaxy trio',
  'galaxy-group': 'Galaxy group',
  'open-cluster': 'Open cluster',
  globular: 'Globular cluster',
  planetary: 'Planetary nebula',
  emission: 'Emission nebula',
  'cluster-nebula': 'Cluster with nebula',
  nebula: 'Nebula',
  reflection: 'Reflection nebula',
  snr: 'Supernova remnant',
  association: 'Stellar association',
  'double-star': 'Double star',
  dark: 'Dark nebula',
}

/** The closest planner type, for filter and difficulty advice; null where none fits honestly. */
export const NGC_TARGET_TYPE: Record<NgcKind, DsoType | null> = {
  galaxy: 'galaxy',
  'galaxy-pair': 'galaxy',
  'galaxy-trio': 'galaxy',
  'galaxy-group': 'galaxy',
  'open-cluster': 'open-cluster',
  globular: 'globular',
  planetary: 'planetary',
  emission: 'emission',
  'cluster-nebula': 'emission',
  nebula: 'nebula',
  reflection: 'reflection',
  snr: 'snr',
  association: 'open-cluster',
  'double-star': 'double-star',
  dark: 'dark-nebula',
}

export interface NgcObject {
  /** e.g. "NGC 7331", "IC 434", "B 33" */
  name: string
  kind: NgcKind
  /** J2000, hours / degrees */
  ra: number
  dec: number
  mag: number | null
  /** major and minor axis, arcminutes */
  maj: number | null
  min: number | null
  /** position angle of the major axis, degrees north through east */
  pa: number | null
  con: string
  /** mean surface brightness, mag per square arcsecond (galaxies) */
  surfBr: number | null
  common: string[]
  /** Messier number and NGC/IC cross identifications */
  other: string[]
}

type Row = [string, NgcKind, number, number, number | null, number | null, number | null, number | null, string, number | null, string, string]

let cache: NgcObject[] | null = null
let byId: Map<string, NgcObject> | null = null
let loading: Promise<NgcObject[]> | null = null

export const ngcId = (o: Pick<NgcObject, 'name'>) => `ngc:${o.name}`

export function loadOpenNgc(): Promise<NgcObject[]> {
  if (cache) return Promise.resolve(cache)
  loading ??= fetch('/data/openngc.json')
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.json() as Promise<{ rows: Row[] }>
    })
    .then((j) => {
      cache = j.rows.map(([name, kind, ra, dec, mag, maj, min, pa, con, surfBr, common, other]) => ({
        name,
        kind,
        ra,
        dec,
        mag,
        maj,
        min,
        pa,
        con,
        surfBr,
        common: common ? common.split('|') : [],
        other: other ? other.split('|') : [],
      }))
      byId = new Map(cache.map((o) => [ngcId(o), o]))
      return cache
    })
    .catch((e) => {
      loading = null
      throw e
    })
  return loading
}

/** Synchronous lookup once loaded (search loads it before anything can be picked). */
export function ngcById(id: string): NgcObject | null {
  return byId?.get(id) ?? null
}

/** Best display name: a common name when there is one, else the designation. */
export const ngcDisplay = (o: NgcObject) => o.common[0] ?? ngcMessier(o) ?? o.name

/** "M34" for objects with a Messier number, else null. */
export const ngcMessier = (o: NgcObject) => {
  const m = o.other.find((x) => x.startsWith('M '))
  return m ? m.replace(' ', '') : null
}

const LABEL_DIFFERS: Partial<Record<NgcKind, true>> = {
  'galaxy-pair': true,
  'galaxy-trio': true,
  'galaxy-group': true,
  'cluster-nebula': true,
  association: true,
}

/**
 * Field to assume, in arcminutes, where the catalogue gives no size: wide enough to take the object
 * in. It is only used to aim pictures and views, and is never shown as the object's size.
 */
const ASSUMED: Partial<Record<DsoType, number>> = { 'open-cluster': 6, emission: 4, nebula: 4, snr: 15, 'double-star': 0.1 }

const squash = (x: string) => x.replace(/\s+/g, '')

/**
 * OpenNGC objects as planner targets, minus those already in the curated list (matched by
 * designation or Messier number). Objects without a catalogued magnitude get an assumed faint
 * one for ranking and are flagged, so lists can say "magnitude not catalogued".
 */
export function ngcTargets(list: readonly NgcObject[], curatedIds: readonly string[]): DeepSkyObject[] {
  const curated = new Set(curatedIds.map(squash))
  const out: DeepSkyObject[] = []
  for (const o of list) {
    if (curated.has(squash(o.name)) || o.other.some((x) => curated.has(squash(x)))) continue
    const type = NGC_TARGET_TYPE[o.kind] ?? 'nebula'
    const maj = o.maj ?? ASSUMED[type] ?? 1
    out.push({
      id: ngcId(o),
      name: ngcDisplay(o),
      type,
      ra: o.ra,
      dec: o.dec,
      mag: o.mag ?? (type === 'double-star' ? 9 : 14),
      magKnown: o.mag != null,
      size: [maj, o.min ?? maj],
      ...(o.maj == null ? { sizeKnown: false } : {}),
      constellation: o.con,
      ...(o.pa != null && o.maj && o.min && o.maj / o.min > 1.15 ? { pa: o.pa } : {}),
      ...(LABEL_DIFFERS[o.kind] ? { label: NGC_LABEL[o.kind] } : {}),
      source: 'ngc',
      ...(ngcMessier(o) ? { showpiece: true } : {}),
    })
  }
  return out
}

let targetsCache: DeepSkyObject[] | null = null
/** Load the catalogue and build its targets once per page (shared by every caller). */
export async function loadNgcTargets(curatedIds: readonly string[]): Promise<DeepSkyObject[]> {
  if (targetsCache) return targetsCache
  const list = await loadOpenNgc()
  targetsCache ??= ngcTargets(list, curatedIds)
  return targetsCache
}

/** The catalogue targets if already loaded (cards opened after the page loads get them all). */
export const loadedNgcTargets = (): readonly DeepSkyObject[] => targetsCache ?? []
