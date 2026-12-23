import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { BrandLogo } from '@/components/store/BrandLogo'
import { getCommerce } from '@/lib/commerce'
import { BRANDS } from '@/lib/store/brands'
import { BEST_SELLERS, TOP_PICKS } from '@/lib/store/featured'
import { toItem } from '@/lib/store/item'

const items = async () => (await getCommerce().getProducts()).map(toItem)

test('every listed brand has an entry and a logo, and every entry has products', async () => {
  const vendors = new Set((await items()).map((i) => i.vendor))
  expect([...vendors].sort()).toEqual(BRANDS.map((b) => b.name).sort())
  for (const b of BRANDS) {
    expect(b.slug).toBe(b.name.toLowerCase())
    const svg = renderToStaticMarkup(<BrandLogo slug={b.slug} />)
    expect(svg).toContain(`aria-label="${b.name}"`)
    expect(svg).not.toMatch(/NaN|undefined/)
  }
})

test('best sellers exist, can be bought and sit in their own collection', async () => {
  const all = await items()
  for (const [pillar, handles] of Object.entries(BEST_SELLERS)) for (const h of handles) {
    const item = all.find((i) => i.handle === h)
    expect(item, h).toBeDefined()
    expect(item!.pillar, h).toBe(pillar)
    expect(item!.stock.canBuy, h).toBe(true)
  }
  for (const h of TOP_PICKS) expect(all.some((i) => i.handle === h), h).toBe(true)
})
