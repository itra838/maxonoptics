// GET /api/geocode?zip=80301 | ?q=Denver | ?lat=..&lon=..
// Zero-key geocoding: Zippopotam.us (US ZIP), Open-Meteo geocoding (city search), and Open-Meteo's
// timezone=auto for ZIP/GPS results. Returns lat, lon, timezone, label and a rough Bortle estimate.
import { cacheLife } from 'next/cache'
import { estimateBortle } from '@/lib/astronomy/sky-variables'

export interface GeocodeResult {
  label: string
  lat: number
  lon: number
  timezone: string | null
  bortleEstimate: number
  population: number | null
}

const UA = { 'user-agent': 'MaxonOptics-SkyPlanner/1.0', accept: 'application/json' }

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000), headers: UA })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

async function timezoneFor(lat: number, lon: number): Promise<string | null> {
  'use cache'
  cacheLife('days')
  try {
    const j = (await getJson(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&timezone=auto&forecast_days=1&current=temperature_2m`,
    )) as { timezone?: string } | null
    return j?.timezone ?? null
  } catch {
    return null
  }
}

async function byZip(zip: string): Promise<GeocodeResult[]> {
  'use cache'
  cacheLife('days')
  const j = (await getJson(`https://api.zippopotam.us/us/${zip}`)) as {
    places?: { 'place name': string; 'state abbreviation': string; latitude: string; longitude: string }[]
  } | null
  const p = j?.places?.[0]
  if (!p) return []
  const lat = Number(p.latitude)
  const lon = Number(p.longitude)
  return [{ label: `${p['place name']}, ${p['state abbreviation']} ${zip}`, lat, lon, timezone: await timezoneFor(lat, lon), bortleEstimate: 5, population: null }]
}

async function byName(q: string): Promise<GeocodeResult[]> {
  'use cache'
  cacheLife('days')
  const j = (await getJson(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`,
  )) as { results?: { name: string; admin1?: string; country_code?: string; latitude: number; longitude: number; timezone?: string; population?: number }[] } | null
  return (j?.results ?? []).map((r) => ({
    label: [r.name, r.admin1, r.country_code === 'US' ? null : r.country_code].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
    timezone: r.timezone ?? null,
    population: r.population ?? null,
    bortleEstimate: estimateBortle(r.population),
  }))
}

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams
  try {
    const zip = sp.get('zip')?.trim()
    if (zip) {
      if (!/^\d{5}$/.test(zip)) return Response.json({ error: 'Enter a 5-digit US ZIP code' }, { status: 400 })
      return Response.json({ results: await byZip(zip) })
    }
    const q = sp.get('q')?.trim()
    if (q) {
      if (q.length < 2 || q.length > 80) return Response.json({ error: 'Search must be 2–80 characters' }, { status: 400 })
      if (/^\d{5}$/.test(q)) return Response.json({ results: await byZip(q) })
      return Response.json({ results: await byName(q) })
    }
    const lat = Number(sp.get('lat'))
    const lon = Number(sp.get('lon'))
    if (sp.has('lat') && sp.has('lon') && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      const rl = Math.round(lat * 100) / 100
      const ro = Math.round(lon * 100) / 100
      return Response.json({ results: [{ label: `${rl.toFixed(2)}°, ${ro.toFixed(2)}°`, lat: rl, lon: ro, timezone: await timezoneFor(rl, ro), bortleEstimate: 5, population: null }] })
    }
    return Response.json({ error: 'Provide zip, q, or lat & lon' }, { status: 400 })
  } catch (e) {
    console.warn('[geocode] upstream failed:', String(e))
    return Response.json({ error: 'Location lookup is unavailable right now. Try again, or use your device location.' }, { status: 502 })
  }
}
