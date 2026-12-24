import { existsSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DIALS } from '@/components/articles/dials'
import { FIGURES } from '@/components/articles/figures'
import { PINS, SLICE } from '@/components/articles/LightPath'
import { articlesFor, getArticles, toCard } from '@/lib/articles/content'
import { SOURCES } from '@/lib/articles/sources'
import { filterArticles, STOPS } from '@/lib/articles/stops'
import { thumbCredits, thumbFor, THUMB_SLUGS } from '@/lib/articles/thumbs'
import { getCommerce } from '@/lib/commerce'
import { PHOTO_IDS } from '@/lib/store/photos'

const all = getArticles()

describe('articles', () => {
  it('are complete, unique and in path order', () => {
    expect(all).toHaveLength(52)
    for (const key of ['slug', 'title', 'seo', 'deck'] as const) expect(new Set(all.map((a) => a[key])).size, key).toBe(all.length)
    expect([...new Set(all.map((a) => a.stop))]).toEqual(STOPS.map((s) => s.id))
  })
  it.each(all.map((a) => [a.slug, a] as const))('%s is well formed', async (slug, a) => {
    const words = a.answer.split(/\s+/).length
    expect(words, 'short answer length').toBeGreaterThanOrEqual(40)
    expect(words, 'short answer length').toBeLessThanOrEqual(90)
    expect(a.sources.length).toBeGreaterThan(0)
    expect(a.headings.length).toBeGreaterThanOrEqual(5)
    expect(new Set(a.headings.map((h) => h.id)).size).toBe(a.headings.length)
    const file = readFileSync(`content/articles/${slug}.mdx`, 'utf8')
    expect(file).not.toContain('—')
    expect(file).not.toMatch(/\b(delve|game.chang|unlock|elevate|seamless|testament|tapestry)/i)
    for (const [, id] of file.matchAll(/<Dial id="([^"]+)"/g)) expect(DIALS).toHaveProperty([id])
    for (const [, id] of file.matchAll(/<Fig id="([^"]+)"/g)) expect(FIGURES).toHaveProperty([id])
    for (const [, id] of file.matchAll(/<Pic id="([^"]+)"/g)) expect(PHOTO_IDS).toContain(id)
    expect(file, 'has a figure or a calculator').toMatch(/<(Dial|Fig) /)
    for (const r of a.related) { expect(r).not.toBe(slug); expect(all.map((x) => x.slug), r).toContain(r) }
    for (const [, href] of file.matchAll(/\]\((\/articles\/[^)]+)\)/g)) expect(all.map((x) => `/articles/${x.slug}`)).toContain(href)
    const [x, y] = PINS[slug], [top, height] = SLICE[a.stop]
    expect(x > 0 && y >= top && y <= top + height, 'pin sits on its own stop').toBe(true)
    for (const g of a.gear) expect(await getCommerce().getProduct(g.handle), g.handle).toBeTruthy()
  })
  it('use every source on file', () => {
    const used = new Set(all.flatMap((a) => a.sources.map((s) => s.key as string)))
    expect(Object.keys(SOURCES).filter((k) => !used.has(k))).toEqual([])
  })
  it('link back from products', () => {
    expect(articlesFor('brackwater-red-headlamp').map((a) => a.slug)).toEqual(['red-light-night-vision'])
    expect(articlesFor('nothing')).toEqual([])
  })
  it('filter by goal and by words', () => {
    const cards = all.map(toCard), find = (q: string, goal = '') => filterArticles(cards, { q, goal }).map((c) => c.slug)
    expect(find('')).toHaveLength(52)
    expect(find('drizzle')).toContain('drizzle-integration')
    expect(find('grey nebula')).toContain('why-nebulae-look-gray')
    expect(find('MOON filter')).toContain('moonlight-astrophotography')
    expect(find('zzz')).toEqual([])
    expect(find('', 'planets').every((s) => all.find((a) => a.slug === s)!.goals.includes('planets'))).toBe(true)
    expect(find('', 'bogus')).toHaveLength(52)
  })
  it('ship their computed pictures', () => { for (const k of [1, 2, 3, 4]) expect(existsSync(`public/figures/spider-${k}.webp`)).toBe(true) })
  it('have a picture in both sizes, small enough to load fast, with a credit when it is not ours', () => {
    expect([...THUMB_SLUGS].sort()).toEqual(all.map((a) => a.slug).sort())
    for (const slug of THUMB_SLUGS) {
      const t = thumbFor(slug)
      expect(t.alt.length, slug).toBeGreaterThan(20)
      for (const [f, max] of [[t.url, 420], [t.small, 130]] as const) { expect(existsSync(`public${f}`), f).toBe(true); expect(statSync(`public${f}`).size / 1024, f).toBeLessThan(max) }
    }
    for (const { slug, credit: c } of thumbCredits()) { expect(c.source, slug).toMatch(/^https:\/\/images\.nasa\.gov\/details\//); expect(c.author, slug).toMatch(/NASA/); expect(c.changes, slug).toMatch(/\S/) }
  })
})
