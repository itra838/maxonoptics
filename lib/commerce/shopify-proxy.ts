// Passes a browser's Storefront API call on to the shop from our own address. Shopify needs this to recognise a visit:
// its visitor cookies then belong to this site, and it knows which country's privacy rules apply.
const VERSION = /^(unstable|20\d\d-\d\d)$/
const PASS = [
  'accept', 'accept-language', 'content-type', 'origin', 'referer', 'user-agent', 'sec-gpc',
  'shopify-storefront-consent-management', 'x-shopify-uniquetoken', 'x-shopify-visittoken',
]
/** Shopify's own cookies. Anything else this site stores is none of its business. */
const COOKIE = /^\s*(_shopify_|_tracking_consent=|_cmp)/
const MAX_BODY = 64_000

export interface ProxyConfig { domain: string; token: string }

export async function proxyStorefront(request: Request, version: string, { domain, token }: ProxyConfig, doFetch: typeof fetch = fetch): Promise<Response> {
  if (!domain || !token || !VERSION.test(version)) return Response.json({ error: 'Not found' }, { status: 404 })
  // Browsers send Origin with every POST, so another website cannot borrow this address.
  const url = new URL(request.url)
  const origin = request.headers.get('origin')
  if (origin && origin.replace(/^https?:\/\//, '') !== (request.headers.get('host') ?? url.host)) return Response.json({ error: 'Forbidden' }, { status: 403 })
  const body = await request.text()
  if (body.length > MAX_BODY) return Response.json({ error: 'Too large' }, { status: 413 })

  const headers = new Headers({ 'x-shopify-storefront-access-token': token, 'sec-shopify-storefront-origin': url.origin })
  for (const name of PASS) {
    const v = request.headers.get(name)
    // What is filled in on a tool's page can be part of its address. The page alone is enough for counting.
    if (v !== null) headers.set(name, name === 'referer' && v.includes('/tools/') ? v.split(/[?#]/)[0] : v)
  }
  const cookie = (request.headers.get('cookie') ?? '').split(';').filter((c) => COOKIE.test(c)).join(';').trim()
  if (cookie) headers.set('cookie', cookie)
  const ip = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim()
  if (ip) headers.set('shopify-storefront-buyer-ip', ip)

  let upstream: Response
  try {
    upstream = await doFetch(`https://${domain}/api/${version}/graphql.json`, { method: 'POST', headers, body, signal: AbortSignal.timeout(20_000) })
  } catch {
    return Response.json({ error: 'The store did not answer' }, { status: 502 })
  }
  const out = new Headers({ 'content-type': upstream.headers.get('content-type') ?? 'application/json', 'cache-control': 'private, no-store' })
  const retry = upstream.headers.get('retry-after')
  if (retry) out.set('retry-after', retry)
  // The cookies name the shop's address, which a browser refuses from this one. Without it they belong to this site.
  for (const c of upstream.headers.getSetCookie()) out.append('set-cookie', c.replace(/;\s*domain=[^;]*/i, ''))
  // Shopify's script reads the visitor's ids and privacy choice from here.
  const timing = upstream.headers.get('server-timing')
  if (timing) out.set('server-timing', timing)
  return new Response(upstream.body, { status: upstream.status, headers: out })
}
