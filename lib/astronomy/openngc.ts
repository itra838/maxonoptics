// The deep-sky catalogue, loaded on demand so it stays out of the page bundle:
//  · /data/openngc.json: OpenNGC (about 12,400 NGC, IC and addendum objects), Mattia Verga, CC BY-SA 4.0.
//  · /data/nebulae.json: about 2,500 more nebulae from Sharpless (1959), Barnard (1927), Lynds (1962,
//    dark nebulae) and van den Bergh (1966), via VizieR, plus their numbers and the Caldwell numbers
//    for objects OpenNGC already has. Built by scripts/astronomy/build-nebulae.mjs.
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
  | 'asterism'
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
  asterism: 'Small star group',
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
  asterism: 'open-cluster',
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
  /** Messier number and NGC/IC cross identifications; Sharpless, Barnard, Lynds, van den Bergh and Caldwell numbers */
  other: string[]
  /** Sharpless's own brightness scale: 1 faint to 3 bright */
  glow?: 1 | 2 | 3
}

type Row = [string, NgcKind, number, number, number | null, number | null, number | null, number | null, string, number | null, string, string, (1 | 2 | 3 | null)?]
export interface Nebulae {
  rows: Row[]
  /** more numbers for objects already listed: OpenNGC name → e.g. ["Sh2-281", "C 20"] */
  also: Record<string, string[]>
  /** Sharpless's brightness class (1 faint to 3 bright) by his number */
  glow?: Record<string, 1 | 2 | 3>
}

let classes: Nebulae['glow']
/** How bright Sharpless found a nebula, 1 faint to 3 bright; null when it isn't on his list or nothing is loaded yet. */
export const sharplessClass = (id: string): 1 | 2 | 3 | null => classes?.[numberIn(id, 'Sh2')?.replace(/^Sh2-/, '') ?? ''] ?? null

/** The nebula lists added to OpenNGC's rows. */
export function withNebulae(rows: readonly Row[], extra: Nebulae | null): readonly Row[] {
  if (!extra?.also) return rows
  return [...rows, ...extra.rows].map((r) => {
    const more = extra.also[r[0]]?.filter((x) => x !== r[0])
    if (!more?.length) return r
    const out: Row = [...r]
    out[11] = [...(r[11] ? r[11].split('|') : []), ...more].join('|')
    return out
  })
}

let cache: NgcObject[] | null = null
let byId: Map<string, NgcObject> | null = null
let loading: Promise<NgcObject[]> | null = null

export const ngcId = (o: Pick<NgcObject, 'name'>) => `ngc:${o.name}`

export function loadOpenNgc(): Promise<NgcObject[]> {
  if (cache) return Promise.resolve(cache)
  loading ??= Promise.all([
    fetch('/data/openngc.json').then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.json() as Promise<{ rows: Row[] }>
    }),
    // The extra nebulae are welcome but not needed: without them the rest still works.
    fetch('/data/nebulae.json')
      .then((r) => (r.ok ? (r.json() as Promise<Nebulae>) : null))
      .catch(() => null),
  ])
    .then(([j, extra]) => {
      classes = extra?.glow
      cache = withNebulae(j.rows, extra).map(([name, kind, ra, dec, mag, maj, min, pa, con, surfBr, common, other, glow]) => ({
        name,
        kind,
        ra,
        dec,
        mag,
        maj,
        min,
        pa,
        // Serpens comes in two parts, which the catalogue names apart.
        con: con.startsWith('Se') && con !== 'Sex' ? 'Ser' : con,
        surfBr,
        common: common ? bestFirst(name, common.split('|')) : [],
        other: other ? other.split('|') : [],
        ...(glow ? { glow } : {}),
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

/** Where the list puts a less known name first: the one people search for and other parts of the page use. */
const USUAL_NAME: Record<string, string> = {
  'Cl 399': 'Coathanger',
  'NGC 253': 'Sculptor Galaxy',
  'NGC 650': 'Little Dumbbell Nebula',
  'NGC 1976': 'Orion Nebula',
  'NGC 2070': 'Tarantula Nebula',
  'NGC 2537': 'Bear-Paw Galaxy',
  'NGC 4755': 'Jewel Box',
  'NGC 6618': 'Omega Nebula',
  'NGC 6705': 'Wild Duck Cluster',
}
function bestFirst(name: string, common: string[]): string[] {
  const usual = USUAL_NAME[name]
  return usual ? [usual, ...common.filter((c) => c.toLowerCase() !== usual.toLowerCase())] : common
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
  asterism: true,
}

/**
 * Field to assume, in arcminutes, where the catalogue gives no size: wide enough to take the object
 * in. It is only used to aim pictures and views, and is never shown as the object's size.
 */
const ASSUMED: Partial<Record<DsoType, number>> = { 'open-cluster': 6, emission: 4, nebula: 4, snr: 15, 'double-star': 0.1 }

const squash = (x: string) => x.replace(/\s+/g, '')

/** Magnitude to rank a Sharpless nebula by, from its brightness class; never shown. */
const GLOW_MAG = { 1: 12, 2: 10, 3: 8 } as const

/** The lists a visitor can pick from, and how their numbers start. */
export const CATALOGUES = [
  { id: 'M', label: 'Messier', test: /^M ?\d/ },
  { id: 'C', label: 'Caldwell', test: /^C ?\d/ },
  { id: 'NGC', label: 'NGC', test: /^NGC/ },
  { id: 'IC', label: 'IC', test: /^IC/ },
  { id: 'Sh2', label: 'Sharpless (glowing gas)', test: /^Sh2-/ },
  { id: 'B', label: 'Barnard (dark)', test: /^B ?\d/ },
  { id: 'LDN', label: 'Lynds LDN (dark)', test: /^LDN/ },
  { id: 'vdB', label: 'van den Bergh (reflection)', test: /^vdB/ },
] as const
export type CatalogueId = (typeof CATALOGUES)[number]['id']

let numbers: Map<string, string[]> | null = null
/** Every catalogue number of a target, curated ones included, once the catalogue is loaded: "NGC 1976", "M 42", "Sh2-281". */
export const numbersOf = (id: string): readonly string[] => numbers?.get(id) ?? [id.replace(/^ngc:/, '')]
/** A target's number in one catalogue ("Sh2-281"), or null. */
export function numberIn(id: string, cat: CatalogueId): string | null {
  const test = CATALOGUES.find((c) => c.id === cat)!.test
  return numbersOf(id).find((n) => test.test(n)) ?? null
}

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
      mag: o.mag ?? (o.glow ? GLOW_MAG[o.glow] : type === 'double-star' ? 9 : 14),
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
  if (!targetsCache) {
    const curated = new Map(curatedIds.map((id) => [squash(id), id]))
    numbers = new Map()
    for (const o of list) {
      const all = [o.name, ...o.other]
      const known = all.map((x) => curated.get(squash(x))).find(Boolean)
      const id = known ?? ngcId(o)
      numbers.set(id, [...new Set([...(numbers.get(id) ?? (known ? [known] : [])), ...all])])
    }
    targetsCache = ngcTargets(list, curatedIds)
  }
  return targetsCache
}

/** The catalogue targets if already loaded (cards opened after the page loads get them all). */
export const loadedNgcTargets = (): readonly DeepSkyObject[] => targetsCache ?? []
