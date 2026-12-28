import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import type { Metadata } from 'next'
import { afterEach, describe, expect, it, vi } from 'vitest'

// The pages load fonts that only the real build can fetch.
vi.mock('next/font/google', () => { const font = () => ({ variable: '', className: '' }); return { Archivo: font, Geist: font, Geist_Mono: font } })

type Page = { metadata?: Metadata; generateMetadata?: (p: { params: Promise<object> }) => Promise<Metadata>; generateStaticParams?: () => object[] | Promise<object[]> }
const FILES = readdirSync('app', { recursive: true, encoding: 'utf8' }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('page.tsx'))
const routeOf = (file: string) => `/${file.replace(/\([^)]+\)\//g, '').replace(/\/?page\.tsx$/, '')}`

/** Every address the site builds, with the head tags its page really produces. */
async function everyPage() {
  const out: { path: string; meta: Metadata }[] = []
  for (const file of FILES) {
    const url = `/app/${file}` // in a variable, because the folder depth differs from page to page
    const page = (await import(/* @vite-ignore */ url)) as Page, route = routeOf(file)
    for (const params of page.generateStaticParams ? await page.generateStaticParams() : [{}]) {
      const path = Object.entries(params).reduce((p, [k, v]) => p.replace(`[${k}]`, v as string), route)
      out.push({ path, meta: page.metadata ?? (await page.generateMetadata!({ params: Promise.resolve(params) })) })
    }
  }
  return out
}
const listed = (m: Metadata) => (m.robots as { index?: boolean } | undefined)?.index === true
const load = async () => ({ pages: await everyPage(), site: await import('@/lib/seo/site'), sitemap: (await (await import('@/lib/seo/sitemap')).sitemapEntries()) })

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules() })

describe.each([['the concept store', ''], ['the store with real products', 'off']])('search listing for %s', (_, flag) => {
  it('gives every page its tags and puts exactly the listed ones in the sitemap', { timeout: 60_000 }, async () => {
    vi.stubEnv('NEXT_PUBLIC_PLACEHOLDER_PRODUCTS', flag)
    vi.resetModules()
    const { pages, site, sitemap } = await load()
    const inSitemap = sitemap.map((e) => e.url.slice(site.SITE_URL.length))
    expect(new Set(inSitemap).size).toBe(inSitemap.length)
    expect([...inSitemap].sort()).toEqual(pages.filter((p) => listed(p.meta)).map((p) => p.path).sort())

    const seen = new Map<string, string>()
    for (const { path, meta } of pages.filter((p) => Object.keys(p.meta).length)) {
      const title = typeof meta.title === 'string' ? `${meta.title} | ${site.SITE_NAME}` : (meta.title as { absolute: string }).absolute
      expect(meta.alternates?.canonical, path).toBe(path)
      expect(meta.robots, path).toBeDefined()
      expect((meta.openGraph?.images as unknown[]).length, path).toBe(1)
      if (!listed(meta)) continue
      expect(seen.get(title), `${path} shares its title "${title}"`).toBeUndefined()
      seen.set(title, path)
      expect(meta.description!.length, `${path} description`).toBeLessThanOrEqual(160)
      if (!path.startsWith('/articles') && !path.startsWith('/tools')) continue // the catalog's own wording can be shorter or longer
      expect(title.length, `${path} title: ${title}`).toBeLessThanOrEqual(65)
      expect(meta.description!.length, `${path} description`).toBeGreaterThanOrEqual(70)
    }

    const store = inSitemap.filter((p) => !p.startsWith('/articles') && !p.startsWith('/tools'))
    if (flag === '') expect(store, 'invented products stay out').toEqual([])
    else { expect(store).toContain('/'); expect(store.filter((p) => p.startsWith('/products/')).length).toBeGreaterThan(20) }
    for (const p of ['/cart', '/checkout', '/compare', '/search']) expect(inSitemap).not.toContain(p)
  })
})

describe('upkeep', () => {
  it('has a listing rule for every page, and no rule without a page', async () => {
    const { PAGE_LISTING } = await import('@/lib/seo/meta')
    expect(Object.keys(PAGE_LISTING).sort(), 'PAGE_LISTING in lib/seo/meta.ts').toEqual(FILES.map(routeOf).sort())
  })
  it('has an up-to-date sharing picture for every article and tool', async () => {
    const { cardKey, SHARE_KEYS, shareCards } = await import('@/lib/seo/share-cards')
    const keys = JSON.parse(readFileSync(SHARE_KEYS, 'utf8'))
    const now = Object.fromEntries(shareCards().map((c) => [c.name, cardKey(c)]))
    expect(keys, 'run: npx tsx scripts/build-share-images.tsx').toEqual(now)
    for (const name of Object.keys(now)) expect(existsSync(`public/og/${name}.png`), name).toBe(true)
  })
  it('lists every tool that has a page', async () => {
    const { SUITE_TOOLS } = await import('@/lib/suite/tools')
    expect(SUITE_TOOLS.map((t) => t.href).sort()).toEqual(FILES.map(routeOf).filter((r) => /^\/tools\/[^/]+$/.test(r)).sort())
  })
})

describe('structured data', () => {
  const get = async (flag: string, provider = '') => {
    vi.stubEnv('NEXT_PUBLIC_PLACEHOLDER_PRODUCTS', flag)
    vi.stubEnv('NEXT_PUBLIC_COMMERCE_PROVIDER', provider)
    vi.resetModules()
    return import('@/lib/seo/schema')
  }
  const items = async (flag: string) => {
    const [{ createCommerce }, item] = await Promise.all([import('@/lib/commerce'), import('@/lib/store/item')])
    return (await createCommerce({ NEXT_PUBLIC_PLACEHOLDER_PRODUCTS: flag }).getProducts()).map((p) => ({ item: item.toItem(p), listing: item.readListing(p.descriptionHtml) }))
  }

  it('never describes an invented product', async () => {
    const { productLd } = await get('')
    for (const p of await items('')) expect(productLd(p.item, p.listing)).toBeNull()
  })
  it('describes a real product without ratings, and with stock only from the live store', async () => {
    const local = await get('off'), real = await items('off')
    for (const p of real) {
      const text = JSON.stringify(local.productLd(p.item, p.listing))
      expect(text).toContain('"price":')
      expect(text).not.toMatch(/aggregateRating|"review|availability/)
    }
    const test = await get('', 'shopify')
    expect(JSON.stringify(test.siteLd()), 'a Shopify store with invented products is still a concept').not.toContain('OnlineStore')
    const live = await get('off', 'shopify')
    expect(JSON.stringify(live.productLd(real[0].item, real[0].listing))).toMatch(/schema\.org\/(InStock|BackOrder|PreOrder|MadeToOrder|OutOfStock)/)
  })
  it('promises returns only when something is for sale', async () => {
    expect(JSON.stringify((await get('')).siteLd())).not.toContain('MerchantReturnPolicy')
    expect(JSON.stringify((await get('off')).siteLd())).toContain('"merchantReturnDays":30')
  })
  it('dates and pictures each article', async () => {
    const { articleLd } = await get('')
    const { getArticles } = await import('@/lib/articles/content')
    for (const a of getArticles()) {
      expect((a.updated ?? a.published) >= a.published, a.slug).toBe(true)
      expect(articleLd(a)).toMatchObject({ datePublished: `${a.published}T12:00:00Z`, image: [expect.stringMatching(/^https:.*\/articles\/[a-z0-9-]+\.webp$/), expect.stringMatching(/^https:.*\.png$/)] })
    }
  })
  it('describes the intro video on its own page and in the sitemap', async () => {
    const { videoLd } = await get('')
    const { INTRO_VIDEO: v } = await import('@/lib/suite/intro-video')
    for (const f of [v.src, v.small, v.poster, v.thumb, v.share]) expect(existsSync(`public${f}`), f).toBe(true)
    // Cloudflare refuses to publish a file over 25 MiB.
    for (const f of [v.src, v.small]) expect(statSync(`public${f}`).size, f).toBeLessThan(25 * 1024 * 1024)
    const ld = videoLd(v) as { hasPart: { startOffset: number; endOffset: number }[] }
    expect(ld).toMatchObject({ '@type': 'VideoObject', uploadDate: v.published, duration: 'PT43S', contentUrl: expect.stringMatching(/^https:.*\.mp4$/) })
    for (const c of ld.hasPart) expect(c.endOffset).toBeGreaterThan(c.startOffset)
    const entries = (await (await import('@/lib/seo/sitemap')).sitemapEntries()).filter((e) => e.videos)
    expect(entries.map((e) => e.url)).toEqual([expect.stringMatching(/\/tools\/sky-planner\/intro$/)])
  })
  it('leaves page sections out of breadcrumbs', async () => {
    const { breadcrumbLd } = await import('@/lib/seo/breadcrumb')
    const { itemListElement } = breadcrumbLd([{ href: '/', label: 'Home' }, { href: '/articles#sky', label: 'In the sky' }, { label: 'Here' }]) as { itemListElement: object[] }
    expect(itemListElement).toEqual([{ '@type': 'ListItem', position: 1, name: 'Home', item: expect.stringMatching(/^https:.*\/$/) }, { '@type': 'ListItem', position: 2, name: 'Here' }])
  })
})
