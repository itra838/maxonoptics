// Fills a Shopify store with the spec fields, collections and products. Safe to run again.
// Run: npm run load:shopify -- --placeholders   (the 145 invented products, development stores only)
//      npm run load:shopify                     (the real catalogue)
//
// Needs an app from Shopify's Dev Dashboard that is installed on the store, with these scopes:
//   write_products, read_products, write_inventory, read_inventory, read_locations, write_publications, read_publications
// and three environment variables: SHOPIFY_SHOP (the part before .myshopify.com), SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET.
// They are read here only and never reach the website.
import { loadCatalog } from '../lib/commerce/catalog-schema'
import { loadPlaceholderCatalog } from '../lib/commerce/placeholder-catalog'
import { ADMIN_API_VERSION, loadStore, type Run } from './lib/shopify-load'

async function main() {
  const need = (name: string) => {
    const v = process.env[name]?.trim()
    if (!v) throw new Error(`${name} is not set.`)
    return v
  }
  const shop = need('SHOPIFY_SHOP').replace(/^https?:\/\//, '').replace(/\.myshopify\.com.*$/, '')
  if (!/^[a-z0-9-]+$/i.test(shop)) throw new Error('SHOPIFY_SHOP should be the part before .myshopify.com.')
  const base = `https://${shop}.myshopify.com/admin`

  const login = await fetch(`${base}/oauth/access_token`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: need('SHOPIFY_CLIENT_ID'), client_secret: need('SHOPIFY_CLIENT_SECRET') }),
  })
  if (!login.ok) throw new Error(`Shopify refused the app (HTTP ${login.status}). Check that it is installed on this store and that both belong to the same organization.`)
  const { access_token: token } = (await login.json()) as { access_token: string }

  const run: Run = async <T>(query: string, variables: Record<string, unknown> = {}) => {
    for (let wait = 1000; ; wait *= 2) {
      const res = await fetch(`${base}/api/${ADMIN_API_VERSION}/graphql.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
        body: JSON.stringify({ query, variables }),
      })
      const body = res.ok ? ((await res.json()) as { data?: T; errors?: { message: string; extensions?: { code?: string } }[] }) : null
      const busy = res.status === 429 || body?.errors?.some((e) => e.extensions?.code === 'THROTTLED')
      if (busy && wait <= 32_000) {
        await new Promise((r) => setTimeout(r, wait))
        continue
      }
      if (!body) throw new Error(`Shopify answered HTTP ${res.status}.`)
      if (body.errors?.length || !body.data) throw new Error(`Shopify: ${body.errors?.map((e) => e.message).join('; ') ?? 'no data'}`)
      return body.data
    }
  }

  const placeholders = process.argv.includes('--placeholders')
  const catalog = placeholders ? loadPlaceholderCatalog() : loadCatalog()
  await loadStore(run, { ...catalog, channel: 'Headless', testStoreOnly: placeholders, log: console.log })
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
