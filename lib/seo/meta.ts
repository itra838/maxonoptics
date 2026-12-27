// Which pages search engines may list, and the head tags every page shares.
import type { Metadata } from 'next'
import { isConceptStore } from '@/lib/commerce'
import { SITE_NAME } from './site'

/**
 * always: genuine content, listed today.
 * store:  listed once the store sells real products (isConceptStore() is false).
 * never:  a visitor's own page, or one with nothing to find on it.
 * Every app/**\/page.tsx needs a line here: tests/seo/seo.test.ts fails without one.
 */
export type Listing = 'always' | 'store' | 'never'
export const PAGE_LISTING: Record<string, Listing> = {
  '/': 'store',
  '/articles': 'always',
  '/articles/[slug]': 'always',
  '/brands': 'store',
  '/brands/[slug]': 'store',
  '/cart': 'never',
  '/checkout': 'never',
  '/choose': 'store',
  '/collections/[handle]': 'store',
  '/compare': 'never',
  '/help': 'store',
  '/help/photos': 'store',
  '/list': 'never',
  '/products/[handle]': 'store',
  '/rig': 'store',
  '/sale': 'store',
  '/schools-and-clubs': 'store',
  '/search': 'never',
  '/setup-check': 'store',
  '/setups': 'store',
  '/setups/[slug]': 'store',
  '/tools': 'always',
  '/tools/backfocus': 'always',
  '/tools/power-check': 'always',
  '/tools/sky-planner': 'always',
  '/tools/sky-planner/intro': 'always',
  '/tools/weather-scorecard': 'always',
  '/tools/photo-check': 'always',
}

const ruleFor = (path: string): Listing => {
  if (Object.hasOwn(PAGE_LISTING, path)) return PAGE_LISTING[path]
  const route = Object.keys(PAGE_LISTING).find((r) => r.includes('[') && new RegExp(`^${r.replace(/\[[^\]]+\]/g, '[^/]+')}$`).test(path))
  if (!route) throw new Error(`Add ${path} to PAGE_LISTING in lib/seo/meta.ts`)
  return PAGE_LISTING[route]
}
export const mayList = (path: string) => {
  const rule = ruleFor(path)
  return rule === 'always' || (rule === 'store' && !isConceptStore())
}

export interface ShareImage { url: string; alt: string; width?: number; height?: number }
export const shareImage = (name: string, alt: string): ShareImage => ({ url: `/og/${name}.png`, alt, width: 1200, height: 630 })
export const DEFAULT_IMAGE = shareImage('default', 'MaxonOptics: free astronomy tools and articles')

export interface PageMeta {
  /** The page's address, without the domain or any filters */
  path: string
  title: string
  /** The title is complete as it is, so " | MaxonOptics" is not added */
  absolute?: boolean
  description: string
  /** The headline on a shared link, when it differs from the search title */
  shareTitle?: string
  image?: ShareImage
  /** False keeps out one page that its rule would allow, such as an invented product. It cannot let a page in. */
  listed?: boolean
  article?: { published: string; modified: string }
}

/** Cuts at a word, for descriptions that were written for the page and not for a search result. */
export function clip(text: string, max = 160) {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length <= max ? t : `${t.slice(0, max - 1).replace(/[\s,;:.]+\S*$/, '')}…`
}

/** Title, description, canonical link, robots rule and share card for one page. Every page.tsx uses this. */
export function pageMeta({ path, title, absolute, description, shareTitle, image = DEFAULT_IMAGE, listed = true, article }: PageMeta): Metadata {
  const text = clip(description), share = shareTitle ?? title
  return {
    title: absolute ? { absolute: title } : title,
    description: text,
    alternates: { canonical: path },
    robots: listed && mayList(path) ? { index: true, follow: true, 'max-image-preview': 'large' } : { index: false, follow: true },
    openGraph: {
      title: share, description: text, url: path, siteName: SITE_NAME, locale: 'en_US', images: [image],
      ...(article ? { type: 'article' as const, publishedTime: article.published, modifiedTime: article.modified } : { type: 'website' as const }),
    },
    twitter: { card: 'summary_large_image', title: share, description: text, images: [image] },
  }
}
