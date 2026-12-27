import { describe, expect, it } from 'vitest'
import { createCommerce } from '@/lib/commerce'
import { cardFacts, firstLine, goodFor, HELP, similar, TILES } from '@/lib/store/browse'
import { BRANDS } from '@/lib/store/brands'
import { applyFacets, facetsFor, readSelection, sortItems } from '@/lib/store/facets'
import { searchItems } from '@/lib/store/search'
import { toItem } from '@/lib/store/item'

const all = (await createCommerce({}).getProducts()).map(toItem)
const pool = (p: string) => (p === 'all' ? all : all.filter((i) => i.pillar === p))
const get = (h: string) => all.find((i) => i.handle === h)!

describe('browsing by interest', () => {
  it('every photo tile and help link opens a list with products in it', () => {
    for (const [p, tiles] of Object.entries(TILES)) for (const t of tiles) {
      const facets = facetsFor(p)
      const params = new URLSearchParams(t.params)
      expect(Object.keys(readSelection(facets, params)).sort(), t.label).toEqual([...new Set(params.keys())].sort())
      expect(applyFacets(pool(p), facets, readSelection(facets, params)).length, `${p}: ${t.label}`).toBeGreaterThan(1)
    }
    for (const h of Object.values(HELP)) {
      const [, p, q] = /^\/collections\/(\w+)\?(.+)$/.exec(h.href) ?? []
      if (p) expect(applyFacets(pool(p), facetsFor(p), readSelection(facetsFor(p), new URLSearchParams(q))).length).toBeGreaterThan(0)
    }
  })
  it('never calls advanced or unsafe gear good for beginners or children', () => {
    for (const i of all) {
      const g = goodFor(i)
      if (i.kind === 'wedge' || i.kind === 'solar-scope' || (i.kind === 'camera' && i.price > 0)) expect(g, i.handle).not.toContain('Kids and families')
      if (g.includes('Beginners') && i.kind === 'scope') expect(i.price, i.handle).toBeLessThan(1000)
      if (i.kind === 'wedge' || i.kind === 'mount' && i.price > 1000) expect(g, i.handle).not.toContain('Beginners')
    }
  })
  it('gives every card a full sentence and no half-empty facts', () => {
    for (const i of all) {
      expect(firstLine(i.blurb), i.handle).toMatch(/[.!?]$/)
      expect(firstLine(i.blurb).length, i.handle).toBeGreaterThan(15)
      for (const f of cardFacts(i)) expect(f, i.handle).not.toMatch(/undefined|NaN/)
    }
    expect(firstLine('A long f/7.9 tube gives sharp planets. It is easy.')).toBe('A long f/7.9 tube gives sharp planets.')
  })
  it('finds what a newcomer would type', () => {
    for (const q of ['telescope for beginners', 'best telescope for kids', 'moon', 'planets', 'travel telescope', 'eclipse']) expect(searchItems(all, q).length, q).toBeGreaterThan(0)
  })
  it('suggests only the same kind of product, never itself', () => {
    for (const i of all) for (const s of similar(i, all)) { expect(s.kind).toBe(i.kind); expect(s.handle).not.toBe(i.handle) }
  })
  it('opens each category on a product you can buy, and keeps every product', () => {
    for (const p of ['telescopes', 'mounts', 'astrophotography', 'solar', 'accessories']) {
      const list = sortItems(pool(p), 'featured')
      expect(list[0].stock.canBuy).toBe(true)
      expect(list).toHaveLength(pool(p).length)
    }
    expect(get('tarnfield-classic-8in-dobsonian')).toBeDefined()
  })
  it('has a brand page for every brand on sale', () => {
    expect([...new Set(all.map((i) => i.vendor))].sort()).toEqual(BRANDS.map((b) => b.name).sort())
  })
})
