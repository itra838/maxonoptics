// GET /api/satellites → today's orbits of the brightest satellites, as CelesTrak's own CSV.
// CelesTrak asks for one download per update (every 2 hours) and to stop on any error, so an answer is
// kept that long, and after a failure nothing is asked for 2 hours. There is no saved copy: an old
// orbit would point at the wrong part of the sky.
import { cacheLife } from 'next/cache'
import { parseOrbits } from '@/lib/astronomy/satellites'

const URL_ = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=csv'
const EVERY = 2 * 3600000
/** Orbits stay useful for a few days if CelesTrak is down. */
const KEEP = 3 * 86400000

async function cachedOrbits(): Promise<string> {
  'use cache'
  cacheLife({ stale: 3600, revalidate: 7200, expire: 86400 })
  const res = await fetch(URL_, {
    signal: AbortSignal.timeout(10000),
    headers: { 'user-agent': 'MaxonOptics-SkyExplorer/1.0', accept: 'text/csv' },
    // Cloudflare's own cache, shared by every copy of the worker in a data centre.
    ...({ cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 7200, '300-599': 7200 } } } as object),
  })
  if (!res.ok) throw new Error(`CelesTrak HTTP ${res.status}`)
  const csv = await res.text()
  if (!parseOrbits(csv).length) throw new Error('CelesTrak: empty list')
  return csv
}

let known: { at: number; csv: string } | null = null
let asking: Promise<string> | null = null
let restUntil = 0

export async function GET() {
  const now = Date.now()
  try {
    if ((!known || now - known.at > EVERY) && now >= restUntil) {
      asking ??= cachedOrbits().finally(() => {
        asking = null
      })
      known = { at: now, csv: await asking }
    }
  } catch (e) {
    restUntil = now + EVERY
    console.warn('[satellites] CelesTrak unavailable:', String(e))
  }
  if (!known || now - known.at > KEEP) return Response.json({ error: 'Satellite orbits are unavailable right now.' }, { status: 502, headers: { 'cache-control': 'no-store' } })
  return new Response(known.csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'public, max-age=3600, s-maxage=7200' } })
}
