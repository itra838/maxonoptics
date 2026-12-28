import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { BrandLogo } from '@/components/store/BrandLogo'
import { getCommerce } from '@/lib/commerce'
import { BRANDS, brandsOf } from '@/lib/store/brands'
import { bestSellers, homePicks } from '@/lib/store/featured'
import { toItem } from '@/lib/store/item'

const items = async () => (await getCommerce().getProducts()).map(toItem)

test('every listed brand has an entry and a logo, and every entry has products', async () => {
  const vendors = new Set((await items()).map((i) => i.vendor))
  expect([...vendors].sort()).toEqual(BRANDS.map((b) => b.name).sort())
  for (const b of BRANDS) {
    expect(b.slug).toBe(b.name.toLowerCase())
    const svg = renderToStaticMarkup(<BrandLogo slug={b.slug} name={b.name} />)
    expect(svg).toContain(`aria-label="${b.name}"`)
    expect(svg).not.toMatch(/NaN|undefined/)
  }
})

test('best sellers come from the products, can be bought and sit in their own part of the store', async () => {
  const all = await items()
  for (const pillar of ['telescopes', 'mounts', 'astrophotography', 'solar', 'accessories']) {
    const list = bestSellers(all, pillar)
    expect(list, pillar).toHaveLength(5)
    expect(list.map((i) => i.o.best_seller_rank)).toEqual([1, 2, 3, 4, 5])
    for (const i of list) expect([i.pillar, i.stock.canBuy], i.handle).toEqual([pillar, true])
  }
  expect(homePicks(all).map((i) => i.o.home_pick_rank)).toEqual([1, 2, 3, 4, 5])
})

test('a new vendor gets a brand entry and a readable name without any code', async () => {
  const [a, ...rest] = await items()
  const brand = brandsOf([{ ...a, vendor: 'William Optics' }, ...rest]).at(-1)!
  expect(brand).toEqual({ slug: 'william-optics', name: 'William Optics', tagline: 'Smart telescopes' })
  expect(renderToStaticMarkup(<BrandLogo slug={brand.slug} name={brand.name} />)).toContain('William Optics')
})
