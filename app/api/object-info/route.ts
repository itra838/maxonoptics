// GET /api/object-info?id=M42 → short Wikipedia summary + lead image for a planner target, a star
// (id=star:<HIP>), a constellation (id=con:<IAU abbreviation>) or a star pattern (id=ast:<id>).
// Only catalogue ids are accepted (mapped server-side to article titles). Cached for days.
import { cacheLife } from 'next/cache'
import { wikiMustMatch, wikiPhotoFits, wikiTitlesFor } from '@/lib/astronomy/wiki'

export interface ObjectInfo {
  title: string
  extract: string
  url: string
  image: { src: string; width: number; height: number } | null
}

interface WikiSummary {
  type?: string
  title?: string
  extract?: string
  content_urls?: { desktop?: { page?: string } }
  thumbnail?: { source: string; width: number; height: number }
  originalimage?: { source: string; width: number; height: number }
}

const WANT = 960

async function fetchSummary(title: string): Promise<ObjectInfo | null> {
  'use cache'
  cacheLife('days')
  const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replaceAll(' ', '_'))}?redirect=true`, {
    signal: AbortSignal.timeout(6000),
    headers: { 'user-agent': 'MaxonOptics-SkyPlanner/1.0', accept: 'application/json' },
  })
  if (res.status === 404) return null
  // Throw (not cached) on rate limits / outages so a transient failure is not remembered for days.
  if (!res.ok) throw new Error(`Wikipedia HTTP ${res.status}`)
  const j = (await res.json()) as WikiSummary
  // Small objects redirect to a long table of objects, which says nothing about this one.
  if (j.type === 'disambiguation' || /^List of /.test(j.title ?? '')) return null
  let image: ObjectInfo['image'] = null
  const o = j.originalimage
  const t = j.thumbnail
  if (o && t) {
    if (o.width <= WANT || /\.svg$/i.test(o.source)) image = { src: o.width <= WANT ? o.source : t.source, width: o.width <= WANT ? o.width : t.width, height: o.width <= WANT ? o.height : t.height }
    else {
      // Wikimedia thumbnails are generated at any width by rewriting the "<n>px-" segment, which TIFF
      // files put after a page number ("lossy-page1-330px-").
      const src = t.source.replace(/([/-])\d+px-/, `$1${WANT}px-`)
      image = { src, width: WANT, height: Math.round((o.height / o.width) * WANT) }
    }
  } else if (o) image = { src: o.source, width: o.width, height: o.height }
  // Only Wikimedia image hosts (allow-listed for next/image); drop tracking query strings.
  if (image) {
    try {
      const u = new URL(image.src)
      if (!/^(upload|thumb)\.wikimedia\.org$/.test(u.hostname)) image = null
      else image = { ...image, src: u.origin + u.pathname }
    } catch {
      image = null
    }
  }
  return {
    title: j.title ?? title,
    extract: j.extract ?? '',
    url: j.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`,
    image,
  }
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('id') ?? ''
  const titles = id.length <= 40 ? wikiTitlesFor(id) : []
  if (!titles.length) return Response.json({ error: 'Unknown object' }, { status: 404 })
  try {
    let info: ObjectInfo | null = null
    const must = wikiMustMatch(id)
    for (const t of titles) {
      info = await fetchSummary(t)
      if (info?.extract && (!must || must.test(info.extract))) break
      info = null
    }
    if (!info) return Response.json({ error: 'No article found' }, { status: 404 })
    if (info.image && !wikiPhotoFits(id, info.image.src, info.title)) info = { ...info, image: null }
    return Response.json(info, { headers: { 'cache-control': 'public, max-age=3600, s-maxage=86400' } })
  } catch {
    return Response.json({ error: 'Wikipedia is unreachable right now' }, { status: 502 })
  }
}
