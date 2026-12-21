// The only commerce touchpoint in this tool, through '@/lib/commerce' (ESLint enforces it).
// It reads published specifications. No prices, images or cart.
import { getCommerce } from '@/lib/commerce'
import { CATALOG, findFilter, findPart, type TrainState } from './catalog'

export interface StoreSpec {
  handle: string
  title: string
  type: string
  thread: string | null
  backfocus: string | null
  flange: string | null
  filter: string | null
  inTrain: boolean
}

const mm = (x: number | undefined) => (x === undefined ? null : `${x} mm`)

export async function loadStoreSpecs(): Promise<Omit<StoreSpec, 'inTrain'>[]> {
  const linked = new Set([...CATALOG.parts, ...CATALOG.filters].flatMap((x) => x.store_handles ?? []))
  const products = await getCommerce().getProducts({ first: 250 })
  return products
    .filter((p) => linked.has(p.handle) || p.optics.backfocus_required_mm !== undefined || p.optics.flange_distance_mm !== undefined)
    .map((p) => ({
      handle: p.handle, title: p.title, type: p.productType, thread: p.optics.thread_interface?.join(', ') ?? null,
      backfocus: p.optics.backfocus_required_mm === undefined ? null : /^[\d.]+$/.test(p.optics.backfocus_required_mm) ? `${p.optics.backfocus_required_mm} mm` : p.optics.backfocus_required_mm,
      flange: mm(p.optics.flange_distance_mm), filter: mm(p.optics.filter_thickness_mm),
    }))
}

export function handlesInTrain(s: TrainState): Set<string> {
  return new Set([
    ...s.slots.flatMap((x) => findPart(x.item)?.store_handles ?? []),
    ...s.glass.filter((g) => g.on).flatMap((g) => findFilter(g.item)?.store_handles ?? []),
  ])
}
