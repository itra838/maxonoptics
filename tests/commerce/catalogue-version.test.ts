import { describe, expect, it, vi } from 'vitest'
import { catalogueVersion } from '@/lib/commerce/catalogue-version'

const CFG = { domain: 'shop.myshopify.com', token: 't' }
const page = (nodes: [string, string][], next: string | null = null, collections?: [string, string][]) => {
  const parts = (l: [string, string][]) => ({ nodes: l.map(([id, updatedAt]) => ({ id, updatedAt })) })
  return Response.json({ data: { products: { ...parts(nodes), pageInfo: { hasNextPage: next !== null, endCursor: next } }, ...(collections && { collections: parts(collections) }) } })
}
const read = (...pages: Response[]) => { const f = vi.fn(async () => pages.shift()!); return { version: catalogueVersion(CFG, f), f } }

describe('catalogue version', () => {
  it('stays the same in any order, and changes when a product is edited, added or taken away', async () => {
    const base = await read(page([['a', '1'], ['b', '1']], null, [['c', '1']])).version
    expect(await read(page([['b', '1'], ['a', '1']], null, [['c', '1']])).version).toBe(base)
    const others = await Promise.all([
      read(page([['a', '2'], ['b', '1']], null, [['c', '1']])), read(page([['a', '1']], null, [['c', '1']])),
      read(page([['a', '1'], ['b', '1'], ['d', '1']], null, [['c', '1']])), read(page([['a', '1'], ['b', '1']], null, [['c', '2']])),
    ].map((r) => r.version))
    expect(new Set([base, ...others]).size).toBe(5)
  })
  it('reads every page', async () => {
    const { version, f } = read(page([['a', '1']], 'x', []), page([['b', '1']]))
    expect(await version).toBe(await read(page([['a', '1'], ['b', '1']], null, [])).version)
    expect(f).toHaveBeenCalledTimes(2)
  })
  it('throws instead of guessing when Shopify fails', async () => {
    await expect(read(new Response('busy', { status: 429 })).version).rejects.toThrow('429')
    await expect(read(Response.json({ errors: [{ message: 'no' }] })).version).rejects.toThrow()
  })
})
