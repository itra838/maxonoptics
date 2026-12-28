import { describe, expect, it } from 'vitest'
import { loadPlaceholderCatalog } from '../../lib/commerce/placeholder-catalog'
import { loadStore, productInput, type Run } from '../../scripts/lib/shopify-load'

const catalog = loadPlaceholderCatalog()
const op = (q: string) => /(?:query|mutation) (\w+)/.exec(q)![1]

function store({ dev = true, channels = ['Online Store', 'Headless'], products = [] as string[] } = {}) {
  const calls: { name: string; variables: Record<string, unknown> }[] = []
  let n = 0
  const run = (async (query: string, variables: Record<string, unknown> = {}) => {
    const name = op(query)
    calls.push({ name, variables })
    const id = `gid://${++n}`
    const done = { userErrors: [], product: { id }, collection: { id } }
    switch (name) {
      case 'Store': return {
        shop: { name: 'Test', plan: { partnerDevelopment: dev } }, locations: { nodes: [{ id: 'loc' }] },
        publications: { nodes: channels.map((c) => ({ id: `pub-${c}`, name: c })) },
        metafieldDefinitions: { nodes: [{ key: 'aperture_mm', access: { storefront: 'PUBLIC_READ' } }, { key: 'focal_ratio', access: { storefront: 'NONE' } }] },
      }
      case 'Collections': return { collections: { nodes: [{ id: 'col', handle: 'solar' }] } }
      case 'Handles': return { products: { nodes: products.map((handle) => ({ id: handle, handle })), pageInfo: { hasNextPage: false, endCursor: null } } }
      default: return { result: done }
    }
  }) as Run
  const count = (name: string) => calls.filter((c) => c.name === name).length
  return { run, calls, count }
}
const options = { ...catalog, channel: 'Headless', testStoreOnly: true }

describe('loading a Shopify store', () => {
  it('adds what is missing and publishes only to our own channel', async () => {
    const s = store({ products: [catalog.products[0].handle] })
    expect(await loadStore(s.run, options)).toEqual({ added: 144 })
    expect([s.count('DefinitionCreate'), s.count('DefinitionOpen'), s.count('CollectionCreate'), s.count('ProductSet')]).toEqual([48, 1, 4, 144])
    const published = s.calls.filter((c) => c.name === 'Publish')
    expect(published).toHaveLength(150)
    expect(new Set(published.map((c) => JSON.stringify(c.variables.input)))).toEqual(new Set(['[{"publicationId":"pub-Headless"}]']))
  })
  it('never puts invented products into a store that can sell, and changes nothing without the channel', async () => {
    for (const s of [store({ dev: false }), store({ channels: ['Online Store'] })]) {
      await expect(loadStore(s.run, options)).rejects.toThrow(/not a development store|no single "Headless" channel/)
      expect(s.calls.map((c) => c.name)).toEqual(['Store'])
    }
  })
  it('finds our channel when Shopify named it after the storefront', async () => {
    const s = store({ channels: ['Online Store', 'Maxon Optics Headless'] })
    await loadStore(s.run, options)
    expect(new Set(s.calls.filter((c) => c.name === 'Publish').map((c) => JSON.stringify(c.variables.input)))).toEqual(new Set(['[{"publicationId":"pub-Maxon Optics Headless"}]']))
  })
  it('describes variants, stock and list fields the way Shopify expects', () => {
    const p = catalog.products.find((x) => x.options && x.optics.thread_interface)!
    const input = productInput(p, 'loc')
    expect(input.variants).toHaveLength(p.variants.length)
    expect(input.variants[0].optionValues).toEqual([{ optionName: p.options!.name, name: p.variants[0].optionValue ?? p.variants[0].title }])
    expect(input.variants[0].inventoryQuantities).toEqual([{ locationId: 'loc', name: 'available', quantity: p.variants[0].inventoryQuantity }])
    expect(JSON.parse(input.metafields.find((m) => m.key === 'thread_interface')!.value)).toEqual(p.optics.thread_interface)
  })
})
