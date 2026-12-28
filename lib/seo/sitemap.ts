// The pages search engines should know about, read from the same data as the pages. Server only.
import type { MetadataRoute } from 'next'
import { getArticles } from '@/lib/articles/content'
import { getCommerce } from '@/lib/commerce'
import { brandsOf } from '@/lib/store/brands'
import { getMainCollections } from '@/lib/store/collections'
import { toItem } from '@/lib/store/item'
import { buildSetups } from '@/lib/store/setups'
import { INTRO_VIDEO } from '@/lib/suite/intro-video'
import { SUITE_TOOLS } from '@/lib/suite/tools'
import { mayList, PAGE_LISTING } from './meta'
import { absolute } from './site'

/**
 * Google ignores priority and change frequency, and trusts a date only when it is right. So the only dates here are the
 * articles' own: `published`, or `updated` after a real change to the text.
 */
export async function sitemapEntries(): Promise<MetadataRoute.Sitemap> {
  const items = (await getCommerce().getProducts()).map(toItem)
  const brands = brandsOf(items)
  const setups = buildSetups(items)
  const soon = SUITE_TOOLS.filter((t) => t.status !== 'live').map((t) => t.href)
  const empty = [...(brands.length ? [] : ['/brands']), ...(setups.length ? [] : ['/setups'])]
  const articles = getArticles().map((a) => ({ path: `/articles/${a.slug}`, date: a.updated ?? a.published }))
  const newest = articles.map((a) => a.date).sort().at(-1)

  const pages: { path: string; date?: string }[] = [
    ...Object.keys(PAGE_LISTING).filter((p) => !p.includes('[') && !soon.includes(p) && !empty.includes(p)).map((path) => ({ path, ...(path === '/articles' && { date: newest }) })),
    ...articles,
    ...['all', ...(await getMainCollections()).map((c) => c.handle)].map((h) => ({ path: `/collections/${h}` })),
    ...brands.map((b) => ({ path: `/brands/${b.slug}` })),
    ...setups.filter((s) => !s.parts.some((p) => p.item.placeholder)).map((s) => ({ path: `/setups/${s.slug}` })),
    ...items.filter((i) => !i.placeholder).map((i) => ({ path: `/products/${i.handle}` })),
  ]
  const v = INTRO_VIDEO
  const videos = [{
    title: v.name, description: v.description, thumbnail_loc: absolute(v.share), content_loc: absolute(v.src),
    duration: v.seconds, publication_date: v.published,
  }]
  return pages.filter((p) => mayList(p.path)).map(({ path, date }) => ({
    url: absolute(path), ...(date && { lastModified: date }), ...(path === v.path && { videos }),
  }))
}
