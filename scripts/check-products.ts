// Lists products with missing, odd or contradictory specs, and what each gap affects.
// Run: npm run check:products  ->  exports/product-check.csv and a summary here.
// It reads the store the environment points at: the local catalog, or Shopify once NEXT_PUBLIC_COMMERCE_PROVIDER=shopify is set.
import { mkdirSync, writeFileSync } from 'node:fs'
import { isConceptStore, getCommerce } from '../lib/commerce'
import { checkProducts } from '../lib/store/spec-check'
import { toCsv } from './lib/shopify-csv'

async function main() {
  const products = await getCommerce().getProducts()
  const found = checkProducts(products)
  mkdirSync('exports', { recursive: true })
  writeFileSync('exports/product-check.csv', toCsv([['Level', 'Product', 'Handle', 'Problem', 'Affects'], ...found.map((f) => [f.level, f.title, f.handle, f.problem, f.affects])]), 'utf8')
  console.log(`${products.length} products checked${isConceptStore() ? ' (the invented ones)' : ''}, ${found.length} findings`)
  for (const [level, list] of Map.groupBy(found, (f) => f.level)) {
    console.log(`\n${level}: ${list.length}`)
    for (const f of list.slice(0, 15)) console.log(`  ${f.title}: ${f.problem}. Affects: ${f.affects}`)
    if (list.length > 15) console.log(`  and ${list.length - 15} more in exports/product-check.csv`)
  }
}
void main()
