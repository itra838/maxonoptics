// Parts in one basket that can't work together.
import { check } from './fit'
import type { StoreItem } from './item'

export interface Conflict { a: StoreItem; b: StoreItem; why: string }

/** A smart telescope is a telescope too: an eyepiece bought for the Dobsonian beside it is no mistake. */
const family = (k: StoreItem['kind']) => (k === 'smart' ? 'scope' : k)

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
      const alternative = (x: StoreItem, kind: StoreItem['kind']) => all.some((o) => o !== x && family(o.kind) === family(kind) && !['no', undefined].includes(check(x, o)?.fit))
      if (alternative(a, b.kind) || alternative(b, a.kind)) continue
      out.push({ a, b, why: v.why })
    }
  })
  return out
}
