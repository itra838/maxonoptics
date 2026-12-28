// Export the seed catalog as a Shopify Admin product-import CSV plus metafield definitions.
// Run: npm run export:shopify  (add `-- --placeholders` for the 145 invented products, for the TEST store only)
//  ->  exports/shopify-products.csv, exports/shopify-metafield-definitions.json
//
// Import order in Shopify Admin (Shopify only imports metafields that already exist):
//   1. Create the `optics.*` product metafield definitions from exports/shopify-metafield-definitions.json
//      (Settings > Custom data > Products).
//   2. Create the five automated collections (telescopes, astrophotography, mounts, solar, accessories),
//      each with the condition "Product tag is equal to pillar:<handle>".
//   3. Import exports/shopify-products.csv (Products > Import).
//
// Ops checklist before launch:
//   - Run `npm run check:products` for missing or odd specs.
//   - The optics metafield definitions need Storefront API access enabled (otherwise the storefront
//     cannot read optics.* values).
//   - The Storefront access token needs the unauthenticated_read_product_inventory scope for
//     quantityAvailable (the 4-tier inventory status depends on it).
//   - Variant weights are required before launch (the seed leaves weightGrams blank where unknown).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadCatalog } from '../lib/commerce/catalog-schema'
import { loadPlaceholderCatalog } from '../lib/commerce/placeholder-catalog'
import { buildHeader, buildMetafieldDefinitions, productToRows, toCsv } from './lib/shopify-csv'

const root = process.cwd()
if (!existsSync(join(root, 'package.json'))) {
  throw new Error('Run from the repository root (package.json not found in cwd).')
}

const placeholders = process.argv.includes('--placeholders')
const { products } = placeholders ? loadPlaceholderCatalog() : loadCatalog()
const header = buildHeader()
// Test products stay off Shopify's own store pages and every other channel; only the Headless channel gets them, by hand.
const rows = products.flatMap((p) => productToRows(p)).map((r) => (placeholders && r.Title ? { ...r, 'Published on online store': 'false' } : r))
const csv = toCsv([header, ...rows.map((r) => header.map((c) => r[c] ?? ''))])

const outDir = join(root, 'exports')
mkdirSync(outDir, { recursive: true })
writeFileSync(join(outDir, placeholders ? 'shopify-test-products.csv' : 'shopify-products.csv'), csv, 'utf8')
writeFileSync(
  join(outDir, 'shopify-metafield-definitions.json'),
  JSON.stringify(buildMetafieldDefinitions(), null, 2) + '\n',
  'utf8',
)
console.log(`Exported ${products.length} products (${rows.length} rows)`)
