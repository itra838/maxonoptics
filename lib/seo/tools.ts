import { suiteTool } from '@/lib/suite/tools'
import { pageMeta, shareImage } from './meta'

/** Head tags for a suite tool, from its entry in lib/suite/tools.ts. A tool is listed from the day its status is 'live'. */
export function toolMeta(slug: string) {
  const t = suiteTool(slug)
  return pageMeta({ path: t.href, title: t.seo.title, description: t.seo.description, image: shareImage(`tools/${slug}`, `Maxon ${t.name}: ${t.tagline}`), listed: t.status === 'live' })
}
