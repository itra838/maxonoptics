// .tsx, not .ts: the static build for Cloudflare only picks up .tsx files from app/.
import type { MetadataRoute } from 'next'
import { absolute } from '@/lib/seo/site'

/**
 * Nothing is blocked. Pages that should stay out of search say so themselves (lib/seo/meta.ts), and Google can only
 * read that on a page it is allowed to open.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/' }, sitemap: absolute('/sitemap.xml') }
}

/** Tells the static build that this file is written once, at build time. */
export const generateStaticParams = () => []
