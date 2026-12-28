// Zod schemas + loader for the seed catalog (data/catalog/*.json).
// Strict everywhere: `reviews` / `rating` / `reviewCount` keys are rejected (FTC 16 CFR Part 465).
// Only lib/commerce internals may import this; UI goes through @/lib/commerce.
import { z } from 'zod'
import collectionsJson from '../../data/catalog/collections.json'
import productsJson from '../../data/catalog/products.json'
import { OPTICS_CHOICES, OPTICS_METAFIELDS } from './optics'
import type { OpticsSpecs } from './types'

export type PillarHandle = 'telescopes' | 'astrophotography' | 'mounts' | 'solar' | 'accessories'
export const PILLAR_HANDLES = ['telescopes', 'astrophotography', 'mounts', 'solar', 'accessories'] as const

const pillarSchema = z.enum(PILLAR_HANDLES)
const priceSchema = z.string().regex(/^\d+\.\d{2}$/, 'price must be a two-decimal string')

const opticsValueSchemas = {
  single_line_text_field: z.string().min(1),
  number_integer: z.number().int(),
  number_decimal: z.number(),
  boolean: z.boolean(),
  'list.single_line_text_field': z.array(z.string().min(1)).min(1),
} as const

const opticsShape: Record<string, z.ZodType> = {}
for (const f of OPTICS_METAFIELDS) {
  const choices = OPTICS_CHOICES[f.key]
  const one = choices && z.enum(choices as [string, ...string[]])
  opticsShape[f.key] = (one ? (f.type === 'list.single_line_text_field' ? z.array(one).min(1) : one) : opticsValueSchemas[f.type]).optional()
}
export const opticsSchema = z.object(opticsShape).strict() as unknown as z.ZodType<OpticsSpecs>

export const collectionSchema = z
  .object({
    handle: pillarSchema,
    title: z.string().min(1),
    description: z.string().min(1),
    seo: z.object({ title: z.string().min(1), description: z.string().min(1) }).strict(),
  })
  .strict()

export const variantSchema = z
  .object({
    sku: z.string().regex(/^[A-Z0-9]+(-[A-Z0-9]+)*$/, 'sku must be plain ASCII upper-case tokens'),
    title: z.string().min(1),
    optionValue: z.string().min(1).optional(),
    price: priceSchema,
    compareAtPrice: priceSchema.optional(),
    inventoryQuantity: z.number().int().min(0),
    weightGrams: z.number().positive().optional(),
    barcode: z.string().min(1).optional(),
  })
  .strict()
  .refine((v) => v.compareAtPrice === undefined || Number(v.compareAtPrice) > Number(v.price), {
    message: 'compareAtPrice must be greater than price',
  })

export const productSchema = z
  .object({
    handle: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    title: z.string().min(1),
    vendor: z.string().min(1),
    productType: z.string().min(1),
    pillar: pillarSchema,
    descriptionHtml: z.string().min(1),
    tags: z.array(z.string().min(1)),
    mpn: z.string().min(1).optional(),
    options: z.object({ name: z.string().min(1), values: z.array(z.string().min(1)).min(1) }).strict().nullable(),
    variants: z.array(variantSchema).min(1),
    optics: opticsSchema,
    images: z.array(z.object({ url: z.string().min(1), altText: z.string() }).strict()),
    sources: z.array(z.string().min(1)).min(1),
  })
  .strict()

export type SeedCollection = z.infer<typeof collectionSchema>
export type SeedVariant = z.infer<typeof variantSchema>
export type SeedProduct = Omit<z.infer<typeof productSchema>, 'optics'> & { optics: OpticsSpecs }

export function loadCatalog(): { collections: SeedCollection[]; products: SeedProduct[] } {
  const collections = z.array(collectionSchema).parse(collectionsJson)
  const products = z.array(productSchema).parse(productsJson) as SeedProduct[]
  return { collections, products }
}
