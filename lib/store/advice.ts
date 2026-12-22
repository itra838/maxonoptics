// What a basket or rig still needs, and what in it can't work together.
import { check } from './fit'
import type { StoreItem } from './item'
import { completeSetup, type Pick } from './sheet'

export interface Conflict { a: StoreItem; b: StoreItem; why: string }
export interface Missing { for: StoreItem; pick: Pick }

/**
 * A clash counts only when the part has no better partner of that kind: a second telescope that suits the
 * camera means the shopper is buying for two rigs, not making a mistake.
 */
export function findConflicts(items: StoreItem[], context: StoreItem[] = []): Conflict[] {
  const all = [...items, ...context]
  const out: Conflict[] = []
  items.forEach((a, k) => {
    for (const b of [...items.slice(k + 1), ...context]) {
      const v = check(a, b)
      if (v?.fit !== 'no') continue
      const alternative = (x: StoreItem, kind: StoreItem['kind']) => all.some((o) => o.kind === kind && !['no', undefined].includes(check(x, o)?.fit))
      if (alternative(a, b.kind) || alternative(b, a.kind)) continue
      out.push({ a, b, why: v.why })
    }
  })
  return out
}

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
