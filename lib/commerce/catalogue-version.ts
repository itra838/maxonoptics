// A short code that changes whenever a product or collection in Shopify changes. The built site carries the code it was
// built from, so an hourly check can tell whether the pages are behind without reading the whole catalogue.
import { SHOPIFY_API_VERSION } from './providers/shopify'

const QUERY = `query CatalogueVersion($after: String, $collections: Boolean!) {
  products(first: 250, after: $after) { nodes { id updatedAt } pageInfo { hasNextPage endCursor } }
  collections(first: 100) @include(if: $collections) { nodes { id updatedAt } }
}`

interface Part { id: string; updatedAt: string }
interface Answer { data?: { products: { nodes: Part[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } }; collections?: { nodes: Part[] } }; errors?: unknown }

/** Throws when Shopify cannot be read, so a bad moment is never mistaken for a change. */
export async function catalogueVersion({ domain, token }: { domain: string; token: string }, doFetch: typeof fetch = fetch): Promise<string> {
  const parts: string[] = []
  let after: string | null = null
  do {
    const res: Response = await doFetch(`https://${domain}/api/${SHOPIFY_API_VERSION}/graphql.json`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-shopify-storefront-access-token': token },
      body: JSON.stringify({ query: QUERY, variables: { after, collections: after === null } }),
      signal: AbortSignal.timeout(20_000),
    })
    const { data, errors } = (res.ok ? await res.json() : {}) as Answer
    if (!data || errors) throw new Error(`Shopify's catalogue could not be read (HTTP ${res.status})`)
    for (const p of [...data.products.nodes, ...(data.collections?.nodes ?? [])]) parts.push(`${p.id} ${p.updatedAt}`)
    after = data.products.pageInfo.hasNextPage ? data.products.pageInfo.endCursor : null
  } while (after)
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.sort().join('\n')))
  return [...new Uint8Array(hash)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('')
}
