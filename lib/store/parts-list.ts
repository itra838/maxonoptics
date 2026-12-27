// A list of parts in a link: "SKU*2~SKU". Anyone can open it, print it or put it in a cart. Prices are never in the
// link: the page looks them up, so an old link can't show an old price.
import type { ItemVariant, StoreItem } from './item'

export interface ListLine { sku: string; quantity: number }
export const LIST_MAX = 40
const QTY_MAX = 200

export function encodeList(lines: ListLine[]): string {
  const by = new Map<string, number>()
  for (const l of lines) if (l.sku) by.set(l.sku, (by.get(l.sku) ?? 0) + l.quantity)
  return [...by].slice(0, LIST_MAX).map(([sku, q]) => (q > 1 ? `${sku}*${Math.min(q, QTY_MAX)}` : sku)).join('~')
}
export function decodeList(text: string | null): ListLine[] {
  const out = (text ?? '').slice(0, 4000).split('~').flatMap((p): ListLine[] => {
    const m = /^([^*~]{2,80})(?:\*(\d{1,3}))?$/.exec(p.trim())
    return m ? [{ sku: m[1], quantity: Math.min(QTY_MAX, Math.max(1, Number(m[2] ?? 1))) }] : []
  })
  return [...new Map(out.map((l) => [l.sku, l])).values()].slice(0, LIST_MAX)
}
export const listHref = (lines: ListLine[], sets = 1) => `/list?p=${encodeURIComponent(encodeList(lines)).replaceAll('%2A', '*').replaceAll('%7E', '~')}${sets > 1 ? `&sets=${sets}` : ''}`

export interface ListRow { item: StoreItem; variant: ItemVariant; quantity: number }
/** The parts still in the catalog, and how many are not. */
export function readRows(lines: ListLine[], catalogue: StoreItem[]): { rows: ListRow[]; gone: number } {
  const by = new Map(catalogue.flatMap((item) => item.variants.flatMap((variant) => (variant.sku ? [[variant.sku, { item, variant }] as const] : []))))
  const rows = lines.flatMap((l) => { const hit = by.get(l.sku); return hit ? [{ ...hit, quantity: l.quantity }] : [] })
  return { rows, gone: lines.length - rows.length }
}
