import { describe, expect, it } from 'vitest'
import { createCommerce } from '@/lib/commerce'
import { findConflicts, findMissing } from '@/lib/store/advice'
import { applyFacets, facetCounts, facetsFor, readSelection } from '@/lib/store/facets'
import { searchItems } from '@/lib/store/search'
import { check } from '@/lib/store/fit'
import { toItem, type StoreItem } from '@/lib/store/item'
import { buildSetups } from '@/lib/store/setups'
import { MENU } from '@/lib/store/site'

const all = (await createCommerce({ NEXT_PUBLIC_PLACEHOLDER_PRODUCTS: 'on' }).getProducts()).map(toItem)
const get = (h: string): StoreItem => {
  const i = all.find((x) => x.handle === h)
  if (!i) throw new Error(h)
  return i
}
// The menu has to work on what the store shows by default, not on both catalogs together.
const shown = (await createCommerce({}).getProducts()).map(toItem)
const pillar = (p: string) => shown.filter((i) => i.pillar === p)

describe('menu and filters', () => {
  it('every menu link uses real filters and finds something', () => {
    for (const [p, groups] of Object.entries(MENU)) for (const l of groups.flatMap((g) => g.links)) {
      const params = new URLSearchParams(l.params)
      const sel = readSelection(facetsFor(p), params)
      expect(Object.keys(sel).sort(), l.label).toEqual([...new Set(params.keys())].sort())
      expect(applyFacets(pillar(p), facetsFor(p), sel).length, `${p}: ${l.label}`).toBeGreaterThan(0)
    }
  })
  it('a count is exactly what clicking the value returns', () => {
    for (const p of Object.keys(MENU)) {
      const facets = facetsFor(p)
      const first = facetCounts(pillar(p), facets, {})[0]
      const base = { [first.facet.id]: [first.values[0].slug] }
      for (const { facet, values } of facetCounts(pillar(p), facets, base)) for (const v of values) {
        expect(applyFacets(pillar(p), facets, { ...base, [facet.id]: [v.slug] }).length, `${p} ${facet.id} ${v.slug}`).toBe(v.count)
      }
    }
  })
})

describe('search', () => {
  it('finds products by name, thread and spec', () => {
    expect(searchItems(all, 'am5n')[0].handle).toMatch(/am5n/)
    expect(searchItems(all, 'asi2600')[0].handle).toMatch(/asi2600/)
    expect(searchItems(all, 'imx571').length).toBeGreaterThan(1)
    expect(searchItems(all, 'm48 spacer').length).toBeGreaterThan(0)
  })
  it('needs every word to match, and an empty search finds nothing', () => {
    expect(searchItems(all, 'am5n zzzz')).toEqual([])
    expect(searchItems(all, '  ')).toEqual([])
  })
})

describe('cart advice', () => {
  it('flags a mount that cannot carry the telescope, but not when a second mount can', () => {
    const [scope, weak, strong] = [get('velmora-vt-130-f-7-apo-triplet'), get('drexmoor-eq3-manual-equatorial-mount'), all.find((i) => i.kind === 'mount' && check(i, get('velmora-vt-130-f-7-apo-triplet'))?.fit === 'fits')!]
    expect(findConflicts([scope, weak])).toHaveLength(1)
    expect(findConflicts([scope], [weak])).toHaveLength(1)
    expect(findConflicts([scope, strong])).toEqual([])
  })
  it('asks for power with a cooled camera, unless the shopper has a supply', () => {
    const cam = get('zwo-asi2600mc-pro')
    const need = findMissing([cam], all)
    expect(need.map((m) => get(m.pick.handle).kind)).toContain('power')
    expect(findMissing([cam], all, [get(need[0].pick.handle)]).map((m) => get(m.pick.handle).kind)).not.toContain('power')
  })
  it('has no complaint about any complete setup', () => {
    for (const s of buildSetups(all)) expect(findConflicts(s.parts.map((p) => p.item)), s.slug).toEqual([])
  })
})
