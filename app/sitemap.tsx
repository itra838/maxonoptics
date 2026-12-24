// .tsx, not .ts: the static build for Cloudflare only picks up .tsx files from app/.
import { sitemapEntries } from '@/lib/seo/sitemap'

export default sitemapEntries

/** Tells the static build that this file is written once, at build time. */
export const generateStaticParams = () => []
