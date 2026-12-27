// Server-side reads shared by the store's pages.
import { cache } from 'react'
import { getCommerce } from '@/lib/commerce'
import { applyFacets, facetsFor, readSelection } from '@/lib/store/facets'
import { firstLine } from '@/lib/store/browse'
import { toItem, type StoreItem } from '@/lib/store/item'
import { MENU, PILLARS } from '@/lib/store/site'
import type { MenuPillar } from './Header'

export const getItems = cache(async (): Promise<StoreItem[]> => (await getCommerce().getProducts()).map(toItem))

/** Menu links with live counts. A link that would open an empty page is left out. */
export async function getMenu(): Promise<MenuPillar[]> {
  const all = await getItems()
  return PILLARS.map((p) => {
    const items = all.filter((i) => i.pillar === p.handle)
    const facets = facetsFor(p.handle)
    const groups = (MENU[p.handle] ?? []).map((g) => ({
      title: g.title,
      expert: g.expert ?? false,
      links: g.links.map((l) => ({ ...l, count: applyFacets(items, facets, readSelection(facets, new URLSearchParams(l.params))).length })).filter((l) => l.count > 0),
    })).filter((g) => g.links.length)
    return { handle: p.handle, title: p.title, line: p.line, count: items.length, groups }
  })
}

/** Only what the browser needs: one sentence for the card, and the rest of the description stays on the server. */
export const slim = (i: StoreItem): StoreItem => ({ ...i, blurb: firstLine(i.blurb) })
