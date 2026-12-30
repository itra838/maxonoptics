// Cloudflare Worker for the live preview. Static pages come straight from out/ (see wrangler.jsonc);
// only /api/* and /videos/* reach this file. The API reuses the Next.js route handlers unchanged.
import { GET as forecastHistory } from '../app/api/forecast-history/route'
import { GET as geocode } from '../app/api/geocode/route'
import { GET as objectInfo } from '../app/api/object-info/route'
import { GET as satellites } from '../app/api/satellites/route'
import { GET as skyConditions } from '../app/api/sky-conditions/route'
import { GET as smallBodies } from '../app/api/small-bodies/route'
import { proxyStorefront } from '../lib/commerce/shopify-proxy'
import { withSecurityHeaders } from '../lib/seo/security-headers'
import { rebuildIfBehind, shopOf, type Env } from './refresh'
import { serveVideo } from './video'

const routes: Record<string, (request: Request) => Promise<Response>> = {
  '/api/forecast-history': forecastHistory,
  '/api/geocode': geocode,
  '/api/object-info': objectInfo,
  '/api/satellites': satellites,
  '/api/sky-conditions': skyConditions,
  '/api/small-bodies': smallBodies,
}

interface Context {
  waitUntil(promise: Promise<unknown>): void
}

async function answer(request: Request, env: Env, ctx: Context): Promise<Response> {
  const { pathname } = new URL(request.url)
  if (pathname.startsWith('/videos/')) return serveVideo(request, env.ASSETS)
  // The cart and the visit counting, passed on to Shopify. Never cached.
  const shop = /^\/api\/([^/]+)\/graphql\.json$/.exec(pathname)
  if (shop) return request.method === 'POST' ? proxyStorefront(request, shop[1], shopOf(env)) : Response.json({ error: 'Method not allowed' }, { status: 405 })
  const handler = routes[pathname]
  if (!handler) return Response.json({ error: 'Not found' }, { status: 404 })
  if (request.method !== 'GET') return Response.json({ error: 'Method not allowed' }, { status: 405 })

  const cache = (caches as unknown as { default: Cache }).default
  const hit = await cache.match(request)
  if (hit) return hit
  const response = await handler(request)
  // Handlers mark what may be kept with cache-control (failed look-ups are never stored).
  if (response.ok && response.headers.get('cache-control')?.startsWith('public')) {
    ctx.waitUntil(cache.put(request, response.clone()))
  }
  return response
}

const worker = {
  /** Pages get the security headers from out/_headers; what this file answers needs them added here. */
  fetch: async (request: Request, env: Env, ctx: Context): Promise<Response> => withSecurityHeaders(await answer(request, env, ctx)),

  /** Runs every hour, see "triggers" in wrangler.jsonc. */
  async scheduled(_event: unknown, env: Env): Promise<void> {
    console.log(`[refresh] ${await rebuildIfBehind(env)}`)
  },
}

export default worker
