// The full OpenNGC deep-sky database (about 12,400 NGC, IC and addendum objects), loaded on demand
// from /data/openngc.json so it stays out of the page bundle. Mattia Verga, CC BY-SA 4.0.
import type { TargetType } from './types'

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
export const NGC_TARGET_TYPE: Record<NgcKind, TargetType | null> = {
  galaxy: 'galaxy',
  'galaxy-pair': 'galaxy',
  'galaxy-trio': 'galaxy',
  'galaxy-group': 'galaxy',
  'open-cluster': 'open-cluster',
  globular: 'globular',
  planetary: 'planetary',
  emission: 'emission',
  'cluster-nebula': 'emission',
  nebula: null,
  reflection: 'reflection',
  snr: 'snr',
  association: 'open-cluster',
  'double-star': 'double-star',
  dark: null,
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
export const ngcDisplay = (o: NgcObject) => o.common[0] ?? o.name
