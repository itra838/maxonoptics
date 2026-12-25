// GET /api/small-bodies → orbit elements of comets near the Sun and of bright asteroids, from NASA JPL.
// JPL doesn't allow calls from visitors' browsers and wants one request at a time, so this asks once a
// day and passes the answer on. When JPL can't be reached, a saved copy steps in and says how old it is.
import { cacheLife } from 'next/cache'
import saved from '@/data/astronomy/small-bodies.json'
import { fetchSmallBodies, type SmallBodiesPayload, type SmallBody } from '@/lib/astronomy/small-bodies'

const DAY = 86400000

async function cachedBodies(): Promise<SmallBodiesPayload> {
  'use cache'
  cacheLife('days')
  const now = Date.now()
  return { bodies: await fetchSmallBodies(now), fetchedAt: new Date(now).toISOString(), source: 'live' }
}

// Also remembered here, because the Cloudflare build has no 'use cache': one question at a time, one
// answer a day, and an hour's rest after a failure.
let known: { at: number; payload: SmallBodiesPayload } | null = null
let asking: Promise<SmallBodiesPayload> | null = null
let restUntil = 0

export async function GET() {
  const now = Date.now()
  try {
    if (!known || now - known.at > DAY) {
      if (now < restUntil) throw new Error('resting after a failure')
      asking ??= cachedBodies().finally(() => {
        asking = null
      })
      known = { at: now, payload: await asking }
    }
    return Response.json(known.payload, { headers: { 'cache-control': 'public, max-age=3600, s-maxage=86400' } })
  } catch (e) {
    if (now >= restUntil) {
      restUntil = now + 3600000
      console.warn('[small-bodies] JPL unavailable:', String(e))
    }
    const payload: SmallBodiesPayload = known?.payload ?? { bodies: saved.bodies as SmallBody[], fetchedAt: saved.fetchedAt, source: 'saved' }
    return Response.json(payload, { headers: { 'cache-control': 'public, max-age=1800' } })
  }
}
