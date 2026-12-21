// Typed access to the spacing reference data, the editable train state, and the step that turns
// that state into the plain numbers the math module works on.
import raw from '@/data/astronomy/backfocus-catalog.json'
import { BK7_INDEX, type Evidence, type GlassMethod, type LengthBasis, type OpticalTrain, type PartKind, type Port } from '@/lib/astronomy/backfocus'

interface Sourced {
  evidence: Exclude<Evidence, 'user'>
  source: string
  url?: string
  note?: string
}
/** Field names follow the store's optics.* metafields where one exists. */
export interface CatalogCorrector extends Sourced {
  id: string
  name: string
  backfocus_required_mm: number | null
  thread_interface: Port
  tolerance_mm: number | null
  datum: string
}
export interface CatalogPart extends Sourced {
  id: string
  kind: PartKind
  name: string
  optical_path_length_mm: number | null
  front: Port
  rear: Port
  published_range_mm?: [number, number]
  includes_tilt_plate?: boolean
  store_handles?: string[]
}
export interface CatalogFilter extends Sourced {
  id: string
  name: string
  filter_thickness_mm: number | null
  refractive_index: number
  store_handles?: string[]
}
export interface BackfocusCatalog {
  revision: string
  correctors: CatalogCorrector[]
  parts: CatalogPart[]
  filters: CatalogFilter[]
}

// The JSON import widens unions to string; tests/backfocus/state.test.ts checks the file against a strict schema.
export const CATALOG = raw as unknown as BackfocusCatalog

const correctorById = new Map(CATALOG.correctors.map((c) => [c.id, c]))
const partById = new Map(CATALOG.parts.map((p) => [p.id, p]))
const filterById = new Map(CATALOG.filters.map((f) => [f.id, f]))
export const findCorrector = (id: string) => correctorById.get(id)
export const findPart = (id: string) => partById.get(id)
export const findFilter = (id: string) => filterById.get(id)

export const CUSTOM = 'custom'
export type SlotKind = PartKind | 'corrector'

export const KIND_LABEL: Record<SlotKind, string> = {
  corrector: 'Corrector', spacer: 'Spacer', adapter: 'Adapter', shim: 'Shim', tilt: 'Tilt plate', oag: 'Off-axis guider',
  rotator: 'Rotator', wheel: 'Filter wheel', drawer: 'Filter drawer', camera: 'Camera',
}
export const MIDDLE_KINDS: PartKind[] = ['spacer', 'adapter', 'shim', 'tilt', 'oag', 'rotator', 'wheel', 'drawer']

/** One place in the train. Fields left undefined fall back to the catalog item. */
export interface SlotState {
  uid: string
  kind: SlotKind
  item: string
  name?: string
  /** Length, or the working distance for the corrector */
  specMm?: number
  measuredMm?: number
  seatOffsetMm?: number
  front?: Port
  rear?: Port
  notes?: string
}
export interface GlassState {
  uid: string
  item: string
  name?: string
  thicknessMm?: number
  index?: number
  host: string
  on: boolean
}
export interface TrainState {
  corrector: SlotState
  slots: SlotState[]
  glass: GlassState[]
  method: GlassMethod
  basis: LengthBasis
}

export const MAX_SLOTS = 16
export const MAX_GLASS = 6
const NO_PORT: Port = { thread: null, gender: null }

let counter = 0
/** Session-local identity for React keys and glass hosting. Never written to links. */
export const newUid = (prefix: string) => `${prefix}-${++counter}`

export function resolveTrain(s: TrainState): OpticalTrain {
  const c = findCorrector(s.corrector.item)
  return {
    corrector: {
      name: s.corrector.name || c?.name || 'Custom corrector',
      nominalMm: s.corrector.specMm ?? c?.backfocus_required_mm ?? null,
      seatOffsetMm: s.corrector.seatOffsetMm ?? 0,
      rear: s.corrector.rear ?? c?.thread_interface ?? NO_PORT,
      toleranceMm: c?.tolerance_mm ?? null,
      evidence: !c || s.corrector.specMm !== undefined ? 'user' : c.evidence,
    },
    parts: s.slots.map((slot) => {
      const p = findPart(slot.item)
      const kind = slot.kind as PartKind
      const overridden = slot.specMm !== undefined
      return {
        uid: slot.uid, kind, name: slot.name || p?.name || `Custom ${KIND_LABEL[kind].toLowerCase()}`,
        specMm: slot.specMm ?? p?.optical_path_length_mm ?? null, measuredMm: slot.measuredMm ?? null,
        front: slot.front ?? p?.front ?? NO_PORT, rear: slot.rear ?? p?.rear ?? NO_PORT,
        evidence: !p || overridden ? 'user' : p.evidence,
        ...(p?.published_range_mm && !overridden ? { publishedRangeMm: p.published_range_mm } : {}),
        ...(p?.includes_tilt_plate && !overridden ? { includesTiltPlate: true } : {}),
      }
    }),
    glass: s.glass.map((g) => {
      const f = findFilter(g.item)
      return {
        uid: g.uid, name: g.name || f?.name || 'Custom glass', thicknessMm: g.thicknessMm ?? f?.filter_thickness_mm ?? null,
        refractiveIndex: g.index ?? f?.refractive_index ?? BK7_INDEX, host: g.host, enabled: g.on,
        evidence: !f || g.thicknessMm !== undefined ? 'user' : f.evidence,
      }
    }),
    method: s.method,
    basis: s.basis,
  }
}

/** Where glass goes when nothing better is known: the first wheel or drawer, else the camera. */
export function defaultHost(slots: SlotState[]): string {
  return (slots.find((s) => s.kind === 'wheel' || s.kind === 'drawer') ?? slots[slots.length - 1]).uid
}

export function addSlot(s: TrainState, item: string, kind: PartKind = 'spacer'): TrainState {
  if (s.slots.length >= MAX_SLOTS) return s
  const slot: SlotState = { uid: newUid('p'), kind: findPart(item)?.kind ?? kind, item }
  return { ...s, slots: [...s.slots.slice(0, -1), slot, s.slots[s.slots.length - 1]] }
}

/** Move a part to an index. The camera always stays last. */
export function moveSlot(s: TrainState, uid: string, to: number): TrainState {
  const from = s.slots.findIndex((x) => x.uid === uid)
  const lastFree = s.slots.length - 2
  if (from < 0 || from > lastFree) return s
  const target = Math.max(0, Math.min(lastFree, to))
  if (target === from) return s
  const slots = [...s.slots]
  const [moved] = slots.splice(from, 1)
  slots.splice(target, 0, moved)
  return { ...s, slots }
}

export function removeSlot(s: TrainState, uid: string): TrainState {
  if (s.slots[s.slots.length - 1].uid === uid) return s
  const slots = s.slots.filter((x) => x.uid !== uid)
  if (slots.length === s.slots.length) return s
  return { ...s, slots, glass: s.glass.map((g) => (g.host === uid ? { ...g, host: defaultHost(slots) } : g)) }
}

export type StarterId = 'color' | 'mono' | 'sct'
export const STARTERS: { id: StarterId; label: string }[] = [
  { id: 'color', label: 'Refractor, color camera, filter drawer' },
  { id: 'mono', label: 'Refractor, mono camera, guider and wheel' },
  { id: 'sct', label: 'Schmidt-Cassegrain, filter ahead of corrector' },
]
const STARTER_ITEMS: Record<StarterId, { corrector: string; parts: string[]; filter: string; host: number | 'ahead' }> = {
  color: { corrector: 'askar-103apo-08x', parts: ['zwo-m48-m48-16-5', 'zwo-fd-m42', 'zwo-asi2600'], filter: 'antlia-2in-mounted', host: 1 },
  mono: { corrector: 'generic-55-m48', parts: ['zwo-oag-l', 'zwo-efw-7x2-bolted', 'zwo-asi2600-bare'], filter: 'antlia-50-unmounted', host: 1 },
  sct: { corrector: 'starizona-sct-corrector-iv', parts: ['starizona-35-3', 'zwo-m42-m42-21', 'zwo-oag', 'zwo-asi533'], filter: 'zwo-duo-band', host: 'ahead' },
}

/** Fixed uids so the server and the browser render the same starter. */
export function starterState(id: StarterId): TrainState {
  const t = STARTER_ITEMS[id]
  const slots = t.parts.map((item, i): SlotState => ({ uid: `${id}-${i}`, kind: findPart(item)!.kind, item }))
  return {
    corrector: { uid: 'corrector', kind: 'corrector', item: t.corrector },
    slots,
    glass: [{ uid: `${id}-g`, item: t.filter, host: t.host === 'ahead' ? 'ahead' : slots[t.host].uid, on: true }],
    method: 'exact',
    basis: 'measured',
  }
}
