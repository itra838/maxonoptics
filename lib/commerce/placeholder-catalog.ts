// Placeholder products: invented brands, specs and prices that stand in for the launch catalogue.
// They live in their own file and carry PLACEHOLDER_TAG, so loadCatalog() and the Shopify export never see them.
// To remove them before launch: delete this file, data/catalog/placeholder-products.json and the branch in index.ts.
import { z } from 'zod'
import placeholderJson from '../../data/catalog/placeholder-products.json'
import { loadCatalog, productSchema, type SeedProduct } from './catalog-schema'

export const PLACEHOLDER_TAG = 'placeholder'

const placeholderSchema = productSchema.refine((p) => p.tags.includes(PLACEHOLDER_TAG), {
  message: `every placeholder product needs the "${PLACEHOLDER_TAG}" tag`,
})

export function loadPlaceholderProducts(): SeedProduct[] {
  return z.array(placeholderSchema).parse(placeholderJson) as SeedProduct[]
}

/** The concept store: the real collections, filled with placeholders only. */
export function loadPlaceholderCatalog(): ReturnType<typeof loadCatalog> {
  return { collections: loadCatalog().collections, products: loadPlaceholderProducts() }
}

/** The seed catalog first, then the placeholders, so real products win wherever order decides. */
export function loadCatalogWithPlaceholders(): ReturnType<typeof loadCatalog> {
  const { collections, products } = loadCatalog()
  return { collections, products: [...products, ...loadPlaceholderProducts()] }
}
