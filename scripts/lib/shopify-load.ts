// Fills a Shopify store through the Admin API: spec fields, the five main collections and the products.
// What is already in the store is left alone, so edits made in Shopify survive a second run.
import type { SeedCollection, SeedProduct } from '../../lib/commerce/catalog-schema'
import { seedToProduct } from '../../lib/commerce/providers/local'
import { deriveProductTags } from '../../lib/commerce/catalog-tags'
import { OPTICS_METAFIELDS, serializeOpticsValue } from '../../lib/commerce/optics'
import { listingOf, toFields, toItem } from '../../lib/store/item'
import { buildMetafieldDefinitions, seoDescription } from './shopify-csv'

export const ADMIN_API_VERSION = '2026-10'
export type Run = <T>(query: string, variables?: Record<string, unknown>) => Promise<T>

export const STORE_QUERY = `query Store {
  shop { name plan { partnerDevelopment } }
  locations(first: 1) { nodes { id } }
  publications(first: 50) { nodes { id name } }
  metafieldDefinitions(first: 250, ownerType: PRODUCT, namespace: "optics") { nodes { key access { storefront } } }
}`
export const COLLECTIONS_QUERY = `query Collections { collections(first: 250) { nodes { id handle } } }`
export const HANDLES_QUERY = `query Handles($after: String) { products(first: 250, after: $after) { nodes { id handle } pageInfo { hasNextPage endCursor } } }`
export const DEFINITION_CREATE = `mutation DefinitionCreate($definition: MetafieldDefinitionInput!) { metafieldDefinitionCreate(definition: $definition) { createdDefinition { id } userErrors { field message } } }`
export const DEFINITION_OPEN = `mutation DefinitionOpen($definition: MetafieldDefinitionUpdateInput!) { metafieldDefinitionUpdate(definition: $definition) { updatedDefinition { id } userErrors { field message } } }`
export const COLLECTION_CREATE = `mutation CollectionCreate($collection: CollectionCreateInput!) { collectionCreate(collection: $collection) { collection { id } userErrors { field message } } }`
export const PRODUCT_SET = `mutation ProductSet($input: ProductSetInput!) { productSet(input: $input, synchronous: true) { product { id } userErrors { field message } } }`
export const PUBLISH = `mutation Publish($id: ID!, $input: [PublicationInput!]!) { publishablePublish(id: $id, input: $input) { userErrors { field message } } }`

export const definitionInput = (d: ReturnType<typeof buildMetafieldDefinitions>[number]) => ({
  ...d, ownerType: 'PRODUCT', access: { storefront: 'PUBLIC_READ' },
})

export const collectionInput = (c: SeedCollection) => ({
  handle: c.handle, title: c.title, descriptionHtml: c.description, seo: c.seo,
  sources: [{ source: {
    title: c.title, targetType: 'PRODUCTS',
    inclusion: { matchType: 'ANY', conditions: [{ productTag: { relation: 'TAGGED_WITH', values: [`pillar:${c.handle}`], matchType: 'ANY' } }] },
  } }],
})

export function productInput(p: SeedProduct, locationId: string) {
  // Facts the description states get their own field too, as in the CSV export.
  const product = seedToProduct(p, [])
  const optics: Record<string, unknown> = { ...toFields(toItem(product).x, listingOf(product).safety), ...p.optics }
  const optionName = p.options?.name ?? 'Title'
  const valueOf = (v: SeedProduct['variants'][number]) => (p.options ? (v.optionValue ?? v.title) : 'Default Title')
  const orderable = (p.optics.inventory_status_mode ?? 'in_stock') !== 'in_stock'
  return {
    handle: p.handle, title: p.title, descriptionHtml: p.descriptionHtml, vendor: p.vendor, productType: p.productType,
    tags: deriveProductTags(p), status: 'ACTIVE', seo: { title: p.title, description: seoDescription(p.descriptionHtml) },
    metafields: OPTICS_METAFIELDS.flatMap((f) => {
      const v = optics[f.key]
      if (v === undefined || v === null) return []
      return [{ namespace: 'optics', key: f.key, type: f.type, value: Array.isArray(v) ? JSON.stringify(v.map(String)) : serializeOpticsValue(f.key, v) }]
    }),
    productOptions: [{ name: optionName, position: 1, values: p.variants.map((v) => ({ name: valueOf(v) })) }],
    variants: p.variants.map((v) => ({
      optionValues: [{ optionName, name: valueOf(v) }],
      sku: v.sku, price: v.price, ...(v.compareAtPrice && { compareAtPrice: v.compareAtPrice }), taxable: true,
      inventoryPolicy: orderable ? 'CONTINUE' : 'DENY',
      inventoryItem: { tracked: true, requiresShipping: true, ...(v.weightGrams && { measurement: { weight: { value: v.weightGrams, unit: 'GRAMS' } } }) },
      inventoryQuantities: [{ locationId, name: 'available', quantity: v.inventoryQuantity }],
    })),
  }
}

interface Options {
  collections: SeedCollection[]
  products: SeedProduct[]
  /** The channel our own site reads. Nothing is published anywhere else. */
  channel: string
  /** Invented products may only go into a development store, which can't take real payments. */
  testStoreOnly: boolean
  log?: (line: string) => void
}

export async function loadStore(run: Run, { collections, products, channel, testStoreOnly, log = () => {} }: Options) {
  const change = async (query: string, variables: Record<string, unknown>, what: string): Promise<{ collection?: { id: string }; product?: { id: string } }> => {
    const data = await run<Record<string, { userErrors: { message: string }[] }>>(query, variables)
    const result = Object.values(data)[0]
    if (result.userErrors.length) throw new Error(`${what}: ${result.userErrors.map((e) => e.message).join('; ')}`)
    return result as { collection?: { id: string }; product?: { id: string } }
  }

  const store = await run<{
    shop: { name: string; plan: { partnerDevelopment: boolean } }
    locations: { nodes: { id: string }[] }
    publications: { nodes: { id: string; name: string }[] }
    metafieldDefinitions: { nodes: { key: string; access: { storefront: string | null } }[] }
  }>(STORE_QUERY)
  if (testStoreOnly && !store.shop.plan.partnerDevelopment) throw new Error(`"${store.shop.name}" is not a development store. Invented products must never go into a store that can sell.`)
  const wanted = channel.toLowerCase()
  // Shopify names the channel after the storefront, e.g. "Maxon Optics Headless".
  const similar = store.publications.nodes.filter((p) => p.name.toLowerCase().includes(wanted))
  const publication = store.publications.nodes.find((p) => p.name.toLowerCase() === wanted) ?? (similar.length === 1 ? similar[0] : undefined)
  if (!publication) throw new Error(`This store has no single "${channel}" channel. It has: ${store.publications.nodes.map((p) => p.name).join(', ') || 'none'}.`)
  const location = store.locations.nodes[0]
  if (!location) throw new Error('This store has no location to hold stock.')
  const publish = (id: string, what: string) => change(PUBLISH, { id, input: [{ publicationId: publication.id }] }, what)

  const fields = new Map(store.metafieldDefinitions.nodes.map((d) => [d.key, d.access.storefront]))
  for (const d of buildMetafieldDefinitions()) {
    if (!fields.has(d.key)) await change(DEFINITION_CREATE, { definition: definitionInput(d) }, d.key)
    // A field our site can't read would silently hide a spec.
    else if (fields.get(d.key) !== 'PUBLIC_READ') await change(DEFINITION_OPEN, { definition: { namespace: d.namespace, key: d.key, ownerType: 'PRODUCT', access: { storefront: 'PUBLIC_READ' } } }, d.key)
  }
  log(`Spec fields ready: ${buildMetafieldDefinitions().length}`)

  const known = new Map((await run<{ collections: { nodes: { id: string; handle: string }[] } }>(COLLECTIONS_QUERY)).collections.nodes.map((c) => [c.handle, c.id]))
  for (const c of collections) {
    const id = known.get(c.handle) ?? (await change(COLLECTION_CREATE, { collection: collectionInput(c) }, c.title)).collection!.id
    await publish(id, c.title)
  }
  log(`Collections ready: ${collections.length}`)

  const there = new Map<string, string>()
  for (let after: string | null = null, more = true; more;) {
    const { products: page }: { products: { nodes: { id: string; handle: string }[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } } } = await run(HANDLES_QUERY, { after })
    for (const p of page.nodes) there.set(p.handle, p.id)
    more = page.pageInfo.hasNextPage
    after = page.pageInfo.endCursor
  }
  let added = 0
  for (const p of products) {
    let id = there.get(p.handle)
    if (!id) {
      id = (await change(PRODUCT_SET, { input: productInput(p, location.id) }, p.title)).product!.id
      if (++added % 25 === 0) log(`Products added: ${added}`)
    }
    await publish(id, p.title)
  }
  log(`Products added: ${added}, already there: ${products.length - added}`)
  return { added }
}
