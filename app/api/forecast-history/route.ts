// GET /api/forecast-history?lat=..&lon=..
// What earlier forecasts said about the last 60 nights. There is no fallback on purpose: an invented
// forecast would end up in someone's record, so a failed source is an error the page explains.
import { cacheLife } from 'next/cache'
import { fetchHistory } from '@/lib/astronomy/forecast-history'

async function cachedHistory(lat: number, lon: number) {
  'use cache'
  cacheLife({ stale: 1800, revalidate: 6 * 3600, expire: 24 * 3600 })
  return fetchHistory(lat, lon)
}

function coord(v: string | null, max: number): number | null {
  if (v === null || v.trim() === '') return null
  const n = Number(v)
  return Number.isFinite(n) && Math.abs(n) <= max ? Math.round(n * 100) / 100 : null
}

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams
  const lat = coord(q.get('lat'), 90)
  const lon = coord(q.get('lon'), 180)
  if (lat === null || lon === null) return Response.json({ error: 'lat and lon are required (decimal degrees)' }, { status: 400 })
  try {
    return Response.json(await cachedHistory(lat, lon), { headers: { 'cache-control': 'public, max-age=3600, stale-while-revalidate=21600' } })
  } catch (e) {
    console.warn('[forecast-history] unavailable:', String(e))
    return Response.json({ error: 'Past forecasts are unavailable right now.' }, { status: 502, headers: { 'cache-control': 'no-store' } })
  }
}
