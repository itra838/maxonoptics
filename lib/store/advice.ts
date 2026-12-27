// What a basket or rig still needs, and what in it can't work together.
import { check } from './fit'
import type { StoreItem } from './item'
import { completeSetup, type Pick } from './sheet'
import { findConflicts } from './conflicts'
import { RIG_PARTS, rigOffer } from './shipping'

export { findConflicts, type Conflict } from './conflicts'

export interface Missing { for: StoreItem; pick: Pick }

/** Required parts that neither the basket nor the shopper's own rig covers. */
export function findMissing(items: StoreItem[], catalogue: StoreItem[], context: StoreItem[] = []): Missing[] {
  const have = [...items, ...context]
  const by = new Map(catalogue.map((i) => [i.handle, i]))
  const out: Missing[] = []
  for (const item of items) {
    for (const pick of completeSetup(item, catalogue)) {
      if (!pick.need || out.some((m) => m.pick.handle === pick.handle)) continue
      const kind = by.get(pick.handle)?.kind
      const covered = have.some((h) => h !== item && h.kind === kind && check(item, h)?.fit !== 'no')
      if (!covered) out.push({ for: item, pick })
    }
  }
  return out
}

export interface Filler { handle: string; title: string; variantId: string; variantTitle: string; price: number }
const cents = (v: number) => Math.round(v * 100) / 100

/**
 * The cheapest useful extras that turn a cart into a complete rig, when they cost no more than the shipping they
 * cancel. They come from what these products already recommend, plus a red light, which suits any night out.
 * `fee` is what shipping costs now.
 */
export function rigFillers(items: StoreItem[], subtotal: number, fee: number, catalogue: StoreItem[], context: StoreItem[] = []): Filler[] {
  const parts = [...new Map(items.map((i) => [i.handle, i])).values()]
  const short = RIG_PARTS - parts.length
  if (fee <= 0 || short <= 0 || rigOffer(parts, subtotal).next === null || findConflicts(parts).length) return []
  const taken = new Set([...parts, ...context].map((i) => i.handle))
  const by = new Map(catalogue.map((i) => [i.handle, i]))
  const night = catalogue.filter((i) => i.tags.includes('red-light') && i.placeholder === parts[0].placeholder && i.stock.canBuy && parts.every((p) => p.pillar !== 'solar'))
  const pool: Filler[] = [
    ...parts.flatMap((p) => completeSetup(p, catalogue).filter((x) => x.canBuy)),
    ...night.map((i) => ({ handle: i.handle, title: i.title, variantId: i.variants[0].id, variantTitle: i.variants[0].title, price: i.variants[0].price })),
  ].map(({ handle, title, variantId, variantTitle, price }) => ({ handle, title, variantId, variantTitle, price }))
  const picks = [...new Map(pool.filter((p) => !taken.has(p.handle)).map((p) => [p.handle, p])).values()].sort((a, b) => a.price - b.price).slice(0, short)
  const added = cents(picks.reduce((t, p) => t + p.price, 0))
  const all = [...parts, ...picks.flatMap((p) => by.get(p.handle) ?? [])]
  return picks.length === short && added <= fee && rigOffer(all, subtotal + added).earned ? picks : []
}
