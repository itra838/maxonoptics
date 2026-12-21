// GET /api/sky-conditions?lat=..&lon=..
// Server-side proxy for Open-Meteo (hourly weather) + 7Timer! ASTRO (seeing/transparency).
// Each upstream is cached ~15 min per ~1 km grid cell; an unreachable/slow source falls back to
// neutral values and is flagged so the UI can say "estimated".
import { cacheLife } from 'next/cache'
import {
  fallbackAstro,
  fallbackHourly,
  fetchOpenMeteo,
  fetchSevenTimer,
  type SkyConditionsPayload,
} from '@/lib/astronomy/weather'

async function cachedOpenMeteo(lat: number, lon: number) {
  'use cache'
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 })
  return fetchOpenMeteo(lat, lon)
}

async function cachedSevenTimer(lat: number, lon: number) {
  'use cache'
  cacheLife({ stale: 300, revalidate: 1800, expire: 3 * 3600 })
  return fetchSevenTimer(lat, lon)
}

function parseCoord(v: string | null, max: number): number | null {
  if (v == null || v.trim() === '') return null
  const n = Number(v)
  return Number.isFinite(n) && Math.abs(n) <= max ? Math.round(n * 100) / 100 : null
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const lat = parseCoord(url.searchParams.get('lat'), 90)
  const lon = parseCoord(url.searchParams.get('lon'), 180)
  if (lat == null || lon == null) {
    return Response.json({ error: 'lat and lon are required (decimal degrees)' }, { status: 400 })
  }
  const now = Date.now()
  const [om, st] = await Promise.allSettled([cachedOpenMeteo(lat, lon), cachedSevenTimer(lat, lon)])
  if (om.status === 'rejected') console.warn('[sky-conditions] Open-Meteo unavailable:', String(om.reason))
  if (st.status === 'rejected') console.warn('[sky-conditions] 7Timer unavailable:', String(st.reason))

  const body: SkyConditionsPayload = {
    lat,
    lon,
    timezone: om.status === 'fulfilled' ? om.value.timezone : null,
    hourly: om.status === 'fulfilled' ? om.value.hourly : fallbackHourly(now),
    astro: st.status === 'fulfilled' ? st.value : fallbackAstro(now),
    sources: {
      openMeteo: om.status === 'fulfilled' ? 'live' : 'fallback',
      sevenTimer: st.status === 'fulfilled' ? 'live' : 'fallback',
    },
    fetchedAt: new Date(now).toISOString(),
  }
  const live = body.sources.openMeteo === 'live' && body.sources.sevenTimer === 'live'
  return Response.json(body, {
    headers: { 'cache-control': live ? 'public, max-age=300, stale-while-revalidate=600' : 'no-store' },
  })
}
