import { describe, expect, it } from 'vitest'
import { getItems, slim } from '@/components/store/data'
import { choose, isComplete, QUESTIONS, readAnswers } from '@/lib/store/choose'
import { findConflicts } from '@/lib/store/conflicts'
import { applyFacets, discount, facetsFor, onSale, sortItems } from '@/lib/store/facets'
import { readBudget, search, searchItems } from '@/lib/store/search'
import { buildKits, KITS } from '@/lib/store/groups'
import { decodeList, encodeList, LIST_MAX, listHref, readRows } from '@/lib/store/parts-list'
import { buildSetups } from '@/lib/store/setups'
import { searchSite } from '@/lib/store/site-search'

const items = (await getItems()).map(slim)
const setups = buildSetups(items)

describe('help me choose', () => {
  const combos = QUESTIONS.reduce<Record<string, string>[]>((all, q) => all.flatMap((a) => q.options.map((o) => ({ ...a, [q.id]: o.id }))), [{}])
  it('answers every combination with something on sale, and within the budget unless the label says how far over', () => {
    for (const c of combos) {
      const a = readAnswers(new URLSearchParams(c))
      if (!isComplete(a)) throw new Error(JSON.stringify(c))
      const { choices, over } = choose(a, items, setups)
      const at = JSON.stringify(c)
      expect(choices.length, at).toBeGreaterThan(0)
      expect(new Set(choices.map((x) => x.id)).size, at).toBe(choices.length)
      if (!over && c.spend !== 'any') for (const x of choices.filter((x) => !/ over$/.test(x.label))) expect(x.price, `${at} ${x.title}`).toBeLessThanOrEqual(Number(c.spend))
      for (const x of choices) {
        expect(x.reasons.length, at).toBeGreaterThan(0)
        expect(JSON.stringify(x.reasons) + x.know + x.label, at).not.toMatch(/undefined|NaN|null/)
      }
    }
  })
  it('ignores answers it does not know', () => {
    expect(isComplete(readAnswers(new URLSearchParams('see=ufos&who=adult')))).toBe(false)
  })
})

describe('parts list', () => {
  it('survives the trip through a link', () => {
    const lines = items.filter((i) => i.variants[0].sku).slice(0, 5).map((i, k) => ({ sku: i.variants[0].sku!, quantity: k + 1 }))
    expect(decodeList(new URL(`https://x.test${listHref(lines, 5)}`).searchParams.get('p'))).toEqual(lines)
    expect(readRows(lines, items)).toMatchObject({ gone: 0 })
    expect(readRows([...lines, { sku: 'NOT-A-PART', quantity: 1 }], items).gone).toBe(1)
  })
  it('keeps every sku in the store readable', () => {
    for (const v of items.flatMap((i) => i.variants)) if (v.sku) expect(decodeList(encodeList([{ sku: v.sku, quantity: 2 }]))).toEqual([{ sku: v.sku, quantity: 2 }])
  })
  it('adds up repeats and shrugs off nonsense', () => {
    expect(encodeList([{ sku: 'AB', quantity: 1 }, { sku: 'AB', quantity: 2 }])).toBe('AB*3')
    expect(decodeList('~~*4~AB*x~')).toEqual([])
    expect(decodeList(null)).toEqual([])
    expect(decodeList(Array.from({ length: 90 }, (_, k) => `P${k}X`).join('~'))).toHaveLength(LIST_MAX)
  })
})

describe('kits for groups', () => {
  it('has every kit in stock, with parts that work together', () => {
    const kits = buildKits(items)
    expect(kits).toHaveLength(KITS.length)
    for (const k of kits) expect(findConflicts(k.parts.map((p) => p.item)), k.name).toEqual([])
  })
  it('drops a kit when a part is gone', () => expect(buildKits(items.filter((i) => !i.handle.startsWith('osterfell')))).toHaveLength(KITS.length - 1))
})

describe('search', () => {
  const first = (q: string) => searchSite(q, setups)[0]?.href
  it('finds pages, tools and setups by the words people use', () => {
    expect(first('return policy')).toBe('/help#returns')
    expect(first('refund')).toBe('/help#returns')
    expect(first('warranty')).toBe('/help#warranty')
    expect(first('sky map')).toBe('/tools/sky-planner')
    expect(first('light pollution')).toBe('/tools/sky-planner')
    expect(first('back focus')).toBe('/tools/backfocus')
    expect(first('teacher')).toBe('/schools-and-clubs')
    expect(first('which telescope')).toBe('/choose')
    expect(first('deals')).toBe('/sale')
  })
  it('stays quiet for a plain product search and for nothing', () => {
    for (const q of ['', 'a', 'barlow', 'the']) expect(searchSite(q, setups), q).toEqual([])
  })
  it('reads an inch however it is typed', () => {
    const want = searchItems(items, '8" dobsonian').map((i) => i.handle)
    expect(want.length).toBeGreaterThan(0)
    for (const q of ['8 inch dobsonian', '8-inch dobsonian', '8in dobsonian', '8 in dobsonian']) expect(searchItems(items, q).map((i) => i.handle), q).toEqual(want)
  })
})

describe('product search', () => {
  const run = (q: string) => search(items, q)
  const top = (q: string) => run(q).items[0]?.handle ?? ''
  it('reads through spelling mistakes and says what it searched for', () => {
    for (const [typed, meant] of [['dobsonain', 'dobsonian'], ['refracter', 'refractor'], ['eyepeice', 'eyepiece'], ['telescpoe', 'telescope']]) {
      expect(run(typed).items.map((i) => i.handle), typed).toEqual(run(meant).items.map((i) => i.handle))
      expect(run(typed).note).toContain(meant)
      expect(run(meant).note).toBeNull()
    }
    expect(run('zzzz').items).toEqual([])
  })
  it('keeps to a budget, and leaves sizes alone', () => {
    const under = run('telescope under 300')
    expect(under.items.length).toBeGreaterThan(2)
    expect(under.items.every((i) => i.price <= 300)).toBe(true)
    expect(under.items[0].kind).toBe('scope')
    expect(run('camera between $200 and $600').items.every((i) => i.price >= 200 && i.price <= 600)).toBe(true)
    expect(run('telescope under 20').note).toContain('Nothing we have')
    expect(readBudget('telescope over 160 mm').budget).toBeNull()
    expect(readBudget('mount under 20 lb').budget).toBeNull()
    expect(readBudget('8in dobsonian').budget).toBeNull()
    expect(readBudget('camera under 1,500')).toMatchObject({ budget: { max: 1500 } })
    expect(readBudget('camera under 1.5k')).toMatchObject({ budget: { max: 1500 } })
  })
  it('knows everyday words', () => {
    expect(top('solar glasses')).toBe('osterfell-eclipse-viewers')
    expect(top('red flashlight')).toBe('brackwater-red-headlamp')
    expect(run('reflector').items.length).toBeGreaterThan(3)
  })
  it('answers products of other stores with the closest ones, and says so', () => {
    expect(run('seestar s50').items.every((i) => i.kind === 'smart')).toBe(true)
    expect(run('asi533mc pro').items.every((i) => i.o.sensor_model?.includes('533'))).toBe(true)
    expect(run('celestron eyepiece').items.slice(0, 4).every((i) => i.kind === 'eyepiece')).toBe(true)
    for (const q of ['seestar', 'asi533', 'celestron', 'nexstar 8se', 'eq6-r pro']) expect(run(q).note, q).toMatch(/^We don't carry/)
    // My rig asks what the shopper owns: a different product would be a wrong answer there.
    expect(searchItems(items, 'seestar')).toEqual([])
  })
  it('sends used gear and orders to an answer', () => {
    expect(searchSite('used', setups)[0].title).toMatch(/new gear only/)
    expect(searchSite('track my order', setups)[0].title).toBe('Where is my order?')
  })
})

describe('sale', () => {
  it('stays the exception: few crossed-out prices, and affordable ones first', () => {
    const list = sortItems(items.filter(onSale), 'saving')
    expect(list.length).toBeGreaterThan(5)
    expect(list.length / items.length).toBeLessThan(0.15)
    expect(list.slice(0, 4).every((i) => i.price < 500)).toBe(true)
  })
  it('has a filter that shows only real reductions, and sorts by percent off', () => {
    const list = applyFacets(items, facetsFor('all'), { sale: ['reduced-price'] })
    expect(list.length).toBeGreaterThan(0)
    expect(list.every((i) => i.was! > i.price)).toBe(true)
    const cuts = sortItems(items.filter(onSale), 'saving').map(discount)
    expect(cuts).toEqual([...cuts].sort((a, b) => b - a))
    expect(facetsFor('sale').some((f) => f.id === 'sale')).toBe(false)
  })
})
