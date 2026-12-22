// The only commerce touchpoint in this tool, through '@/lib/commerce' (ESLint enforces it).
// Turns store products into train parts by their published specifications. No prices, images or cart.
import type { Port, ThreadName } from '@/lib/astronomy/backfocus'
import { getCommerce, type Product } from '@/lib/commerce'
import {
  CATALOG, CUSTOM, KIND_LABEL, MAX_SLOTS, addSlot, defaultHost, findCorrector, findFilter, findPart, newUid,
  type SlotKind, type SlotState, type TrainState,
} from './catalog'
import { LIMITS, cleanText } from './permalink'

export type SpecKind = SlotKind | 'filter'
export type Fit = 'match' | 'mismatch' | 'unknown'
export const SPEC_LABEL: Record<SpecKind, string> = { ...KIND_LABEL, filter: 'Filter' }

export interface StoreSpec {
  handle: string
  title: string
  vendor: string
  kind: SpecKind
  /** Working distance, part length or glass thickness; null when the store lists none */
  lengthMm: number | null
  threads: ThreadName[]
  /** Reference catalog entries for the same product, which add thread sides and sources */
  items: string[]
}

/** More than the store is expected to list. The provider pages through the results. */
const MAX_PRODUCTS = 5000

const linked = new Map<string, { kind: SpecKind; items: string[] }>()
for (const [kind, entries] of [[null, CATALOG.parts], ['filter', CATALOG.filters]] as const) {
  for (const x of entries) {
    for (const h of x.store_handles ?? []) {
      const known = linked.get(h)
      if (known) known.items.push(x.id)
      else linked.set(h, { kind: kind ?? ('kind' in x ? x.kind : 'filter'), items: [x.id] })
    }
  }
}

const within = (x: number | undefined, max: number) => (x !== undefined && Number.isFinite(x) && x >= 0 && x <= max ? x : null)
/** Listings write "55", "55 mm", "Built-In" or prose. Only a plain figure is a number. */
const figure = (s: string | undefined) => {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(?:mm)?\s*$/i.exec(s ?? '')
  return m ? Number(m[1]) : undefined
}
function threadOf(s: string): ThreadName | null {
  const m = /^\s*M(42|48|54|63|68)(?!\d)/i.exec(s)
  if (m) return `M${m[1]}` as ThreadName
  return /\bSCT\b|schmidt/i.test(s) ? 'SCT' : null
}

/** Product types that name their place in the train, most specific first */
const TYPE_KINDS: [RegExp, SpecKind][] = [
  [/off.?axis|\boag\b/i, 'oag'], [/filter wheel/i, 'wheel'], [/filter (drawer|slider)/i, 'drawer'], [/rotator/i, 'rotator'], [/\btilt/i, 'tilt'],
  [/\bshims?\b/i, 'shim'], [/reducer|flattener|corrector/i, 'corrector'], [/spacer|extension/i, 'spacer'], [/adapter/i, 'adapter'],
]

function kindOf(p: Product): SpecKind | null {
  const link = linked.get(p.handle)
  if (link) return link.kind
  const o = p.optics
  const typed = TYPE_KINDS.find(([re]) => re.test(p.productType))?.[1]
  if (typed && typed !== 'corrector') return typed
  if (o.filter_thickness_mm !== undefined || o.bandpass_nm !== undefined) return 'filter'
  if (o.camera_type !== undefined || o.flange_distance_mm !== undefined) return 'camera'
  if (/built.?in/i.test(o.backfocus_required_mm ?? '')) return null
  if (o.backfocus_required_mm !== undefined || typed) return 'corrector'
  return o.optical_path_length_mm !== undefined ? 'adapter' : null
}

export function toStoreSpec(p: Product): StoreSpec | null {
  const kind = kindOf(p)
  if (!kind) return null
  const o = p.optics
  const lengthMm = kind === 'filter' ? within(o.filter_thickness_mm, LIMITS.glassMm)
    : kind === 'corrector' ? within(figure(o.backfocus_required_mm), LIMITS.lengthMm)
      : within(kind === 'camera' ? o.flange_distance_mm : o.optical_path_length_mm, LIMITS.lengthMm)
  const threads = [...new Set((o.thread_interface ?? []).map(threadOf).filter((t) => t !== null))]
  return { handle: p.handle, title: p.title, vendor: p.vendor, kind, lengthMm, threads, items: linked.get(p.handle)?.items ?? [] }
}

export async function loadStoreSpecs(): Promise<StoreSpec[]> {
  return (await getCommerce().getProducts({ first: MAX_PRODUCTS })).map(toStoreSpec).filter((s) => s !== null)
}

/** The slot a product takes over, or null when it is added ahead of the camera. */
function replaces(spec: StoreSpec, s: TrainState): SlotState | null {
  if (spec.kind === 'corrector') return s.corrector
  if (spec.kind === 'camera') return s.slots[s.slots.length - 1]
  if (spec.kind === 'wheel' || spec.kind === 'drawer') return s.slots.find((x) => x.kind === 'wheel' || x.kind === 'drawer') ?? null
  return null
}

/** The thread this product has to meet where it would sit. */
function neighbour(spec: StoreSpec, s: TrainState): ThreadName | null {
  const threaded = s.slots.filter((x) => x.kind !== 'shim')
  if (spec.kind === 'corrector') {
    const first = threaded[0]
    return (first.front ?? findPart(first.item)?.front)?.thread ?? null
  }
  const at = threaded.indexOf(replaces(spec, s) ?? s.slots[s.slots.length - 1])
  const before = threaded[at - 1]
  return (before ? before.rear ?? findPart(before.item)?.rear : s.corrector.rear ?? findCorrector(s.corrector.item)?.thread_interface)?.thread ?? null
}

/** The reference entry that suits this train best, such as the M42 or the M54 version of a drawer. */
const entryFor = (spec: StoreSpec, thread: ThreadName | null) =>
  spec.items.find((id) => thread !== null && findPart(id)?.front.thread === thread) ?? spec.items[0]

export function fitOf(spec: StoreSpec, s: TrainState): Fit {
  if (spec.kind === 'filter') return 'unknown'
  const need = neighbour(spec, s)
  const item = entryFor(spec, need)
  const front = item ? findPart(item)?.front.thread : null
  const has = front ? [front] : spec.threads
  if (!need || need === 'OTHER' || need === 'BOLT' || has.length === 0) return 'unknown'
  return has.includes(need) ? 'match' : 'mismatch'
}

export const specAction = (spec: StoreSpec, s: TrainState): 'swap' | 'add' =>
  (spec.kind === 'filter' ? s.glass.some((g) => g.on) : replaces(spec, s)) ? 'swap' : 'add'
export const trainIsFull = (s: TrainState) => s.slots.length >= MAX_SLOTS

/** Put a store product in the train, in place of the part it would replace. */
export function applySpec(s: TrainState, spec: StoreSpec): TrainState {
  const item = entryFor(spec, neighbour(spec, s)) ?? CUSTOM
  const name = item === CUSTOM ? cleanText(spec.title, LIMITS.name) : undefined
  if (spec.kind === 'filter') {
    const listed = spec.lengthMm !== null && spec.lengthMm !== findFilter(item)?.filter_thickness_mm ? { thicknessMm: spec.lengthMm } : {}
    const old = s.glass.find((g) => g.on)
    const next = { uid: old?.uid ?? newUid('g'), item, ...(name ? { name } : {}), ...listed, host: old?.host ?? defaultHost(s.slots), on: true }
    return { ...s, glass: old ? s.glass.map((g) => (g === old ? next : g)) : [...s.glass, next] }
  }
  const old = replaces(spec, s)
  const listed = spec.lengthMm !== null && spec.lengthMm !== findPart(item)?.optical_path_length_mm ? { specMm: spec.lengthMm } : {}
  // Listings name a thread but not its side or gender, so only a single thread says anything about a port.
  const port: Port | undefined = item === CUSTOM && spec.threads.length === 1 ? { thread: spec.threads[0], gender: null } : undefined
  const fields: Omit<SlotState, 'uid'> = {
    kind: spec.kind, item, ...(name ? { name } : {}), ...listed,
    ...(port && spec.kind !== 'corrector' ? { front: port } : {}), ...(port && spec.kind !== 'camera' ? { rear: port } : {}),
  }
  if (spec.kind === 'corrector') return { ...s, corrector: { uid: s.corrector.uid, ...fields } }
  if (old) return { ...s, slots: s.slots.map((x) => (x === old ? { uid: x.uid, ...fields } : x)) }
  const grown = addSlot(s, item, spec.kind)
  if (grown === s) return s
  return { ...grown, slots: grown.slots.map((x, i) => (i === grown.slots.length - 2 ? { uid: x.uid, ...fields } : x)) }
}

export function isInTrain(spec: StoreSpec, s: TrainState): boolean {
  const name = cleanText(spec.title, LIMITS.name)
  return [s.corrector, ...s.slots, ...s.glass.filter((g) => g.on)].some((x) => (x.item === CUSTOM ? x.name === name : spec.items.includes(x.item)))
}

const RANK: Record<Fit, number> = { match: 0, unknown: 1, mismatch: 2 }

/** Matching threads first, then products with a published figure, then by name. */
export function searchSpecs(specs: StoreSpec[], s: TrainState, f: { query?: string; kind?: SpecKind; fitsOnly?: boolean }): StoreSpec[] {
  const words = (f.query ?? '').toLowerCase().split(/\s+/).filter(Boolean)
  return specs
    .filter((x) => !f.kind || x.kind === f.kind)
    .filter((x) => {
      const text = `${x.vendor} ${x.title} ${SPEC_LABEL[x.kind]} ${x.threads.join(' ')}`.toLowerCase()
      return words.every((w) => text.includes(w))
    })
    .map((x) => ({ x, fit: fitOf(x, s) }))
    .filter(({ fit }) => !f.fitsOnly || fit === 'match')
    .sort((a, b) => RANK[a.fit] - RANK[b.fit] || Number(a.x.lengthMm === null) - Number(b.x.lengthMm === null) || a.x.title.localeCompare(b.x.title, 'en', { numeric: true }))
    .map(({ x }) => x)
}

/** The figure to show: the store's own, else the reference entry this train would use. */
export function lengthOf(spec: StoreSpec, s: TrainState): number | null {
  if (spec.lengthMm !== null) return spec.lengthMm
  const item = entryFor(spec, neighbour(spec, s))
  return item ? findPart(item)?.optical_path_length_mm ?? findFilter(item)?.filter_thickness_mm ?? null : null
}
