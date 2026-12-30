import { afterEach, describe, expect, it, vi } from 'vitest'
import { countsVisits, storefrontProxy } from '@/lib/commerce'
import { proxyStorefront } from '@/lib/commerce/shopify-proxy'

const CFG = { domain: 'shop.myshopify.com', token: 'public-token' }
const post = (headers: Record<string, string> = {}, body = '{"query":"{shop{name}}"}') =>
  new Request('https://site.example/api/2026-10/graphql.json', { method: 'POST', body, headers: { 'content-type': 'application/json', ...headers } })
const upstream = (headers: [string, string][] = []) => vi.fn(async () => new Response('{"data":{}}', { headers }))
const sent = (f: ReturnType<typeof upstream>) => {
  const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
  return { url, headers: init.headers as Headers, body: init.body }
}

describe('the shop, reached from our own address', () => {
  it('passes the call on with our token and the visitor\'s country', async () => {
    const f = upstream()
    const res = await proxyStorefront(post({ 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '9.9.9.9' }), '2026-10', CFG, f)
    expect(res.status).toBe(200)
    expect(sent(f).url).toBe('https://shop.myshopify.com/api/2026-10/graphql.json')
    expect(sent(f).body).toBe('{"query":"{shop{name}}"}')
    expect(sent(f).headers.get('x-shopify-storefront-access-token')).toBe('public-token')
    expect(sent(f).headers.get('shopify-storefront-buyer-ip')).toBe('1.2.3.4')
  })

  it('leaves out what a visitor filled in on a tool\'s page', async () => {
    const f = upstream()
    await proxyStorefront(post({ referer: 'https://site.example/tools/backfocus?v=1&p=x_o.mine' }), '2026-10', CFG, f)
    expect(sent(f).headers.get('referer')).toBe('https://site.example/tools/backfocus')
  })

  it('sends only Shopify\'s own cookies, and no other header a browser adds', async () => {
    const f = upstream()
    await proxyStorefront(post({ cookie: 'secret=1; _shopify_essential=a; other=2; _shopify_analytics=b', authorization: 'x' }), 'unstable', CFG, f)
    expect(sent(f).headers.get('cookie')).toBe('_shopify_essential=a; _shopify_analytics=b')
    expect(sent(f).headers.has('authorization')).toBe(false)
  })

  it('makes the cookies belong to this site and never lets a cache keep the answer', async () => {
    const f = upstream([['set-cookie', '_shopify_cmp=x; path=/; domain=shop.myshopify.com; Secure'], ['set-cookie', '_shopify_essential=y; HttpOnly; Path=/'], ['server-timing', '_y;desc="1"']])
    const res = await proxyStorefront(post(), '2026-10', CFG, f)
    expect(res.headers.getSetCookie()).toEqual(['_shopify_cmp=x; path=/; Secure', '_shopify_essential=y; HttpOnly; Path=/'])
    expect(res.headers.get('server-timing')).toBe('_y;desc="1"')
    expect(res.headers.get('cache-control')).toBe('private, no-store')
  })

  it('refuses other websites, odd versions, huge bodies and a store without a shop', async () => {
    const f = upstream()
    expect((await proxyStorefront(post({ origin: 'https://evil.example' }), '2026-10', CFG, f)).status).toBe(403)
    expect((await proxyStorefront(post({ origin: 'null' }), '2026-10', CFG, f)).status).toBe(403)
    expect((await proxyStorefront(post(), '../admin', CFG, f)).status).toBe(404)
    expect((await proxyStorefront(post({}, 'x'.repeat(70_000)), '2026-10', CFG, f)).status).toBe(413)
    expect((await proxyStorefront(post(), '2026-10', { domain: '', token: '' }, f)).status).toBe(404)
    expect(f).not.toHaveBeenCalled()
    expect((await proxyStorefront(post({ origin: 'https://site.example' }), '2026-10', CFG, f)).status).toBe(200)
  })

  it('says so when the shop does not answer', async () => {
    expect((await proxyStorefront(post(), '2026-10', CFG, vi.fn(async () => { throw new Error('down') }))).status).toBe(502)
  })
})

describe('counting visits', () => {
  afterEach(() => vi.unstubAllEnvs())
  it('is off unless the store runs on Shopify and names its shop number', async () => {
    vi.stubEnv('NEXT_PUBLIC_COMMERCE_PROVIDER', 'local')
    vi.stubEnv('NEXT_PUBLIC_SHOPIFY_SHOP_ID', '123')
    expect(countsVisits()).toBe(false)
    expect((await storefrontProxy(post(), '2026-10')).status).toBe(404)
    vi.stubEnv('NEXT_PUBLIC_COMMERCE_PROVIDER', 'shopify')
    expect(countsVisits()).toBe(true)
    vi.stubEnv('NEXT_PUBLIC_SHOPIFY_SHOP_ID', '')
    expect(countsVisits()).toBe(false)
  })
})
