// CSV-writing logic for the Shopify Admin product export (testable; the CLI entry is scripts/export-shopify-csv.ts).
import type { SeedProduct } from '../../lib/commerce/catalog-schema'
import { seedToProduct } from '../../lib/commerce/providers/local'
import { listingOf, toFields, toItem } from '../../lib/store/item'
import { deriveProductTags } from '../../lib/commerce/catalog-tags'
import { OPTICS_CHOICES, OPTICS_METAFIELDS, serializeOpticsValue } from '../../lib/commerce/optics'

export const SHOPIFY_BASE_COLUMNS: readonly string[] = [
  'Title', 'URL handle', 'Description', 'Vendor', 'Product category', 'Type', 'Tags',
  'Published on online store', 'Status', 'SKU', 'Variant Barcodes', 'Option1 name', 'Option1 value', 'Price',
  'Compare-at price', 'Charge tax', 'Inventory tracker', 'Inventory quantity',
  'Continue selling when out of stock', 'Weight value (grams)', 'Weight unit for display',
  'Requires shipping', 'Fulfillment service', 'Product image URL', 'Image position',
  'Image alt text', 'Gift card', 'SEO title', 'SEO description',
  'Google Shopping / Manufacturer part number (MPN)', 'Google Shopping / Condition',
]

const metafieldColumn = (f: { key: string; label: string }): string =>
  `${f.label} (product.metafields.optics.${f.key})`

export function buildHeader(): string[] {
  return [...SHOPIFY_BASE_COLUMNS, ...OPTICS_METAFIELDS.map(metafieldColumn)]
}

export function toCsv(rows: string[][]): string {
  const esc = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
  return rows.map((r) => r.map(esc).join(',') + '\n').join('')
}

export function seoDescription(html: string): string {
  const text = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  if (text.length <= 160) return text
  const cut = text.slice(0, 160)
  if (text[160] === ' ') return cut.trimEnd()
  const i = cut.lastIndexOf(' ')
  return (i > 0 ? cut.slice(0, i) : cut).trimEnd()
}

export function productToRows(p: SeedProduct): Record<string, string>[] {
  // Facts the description states get their own field too, so the store no longer depends on the wording.
  const product = seedToProduct(p, [])
  const optics = { ...toFields(toItem(product).x, listingOf(product).safety), ...p.optics }
  const mode = p.optics.inventory_status_mode ?? 'in_stock'
  const cont = mode === 'in_stock' ? 'deny' : 'continue'
  const optionName = p.options?.name ?? 'Title'

  const productFields: Record<string, string> = {
    Title: p.title,
    Description: p.descriptionHtml,
    Vendor: p.vendor,
    'Product category': '',
    Type: p.productType,
    Tags: deriveProductTags(p).join(', '),
    'Published on online store': 'true',
    Status: 'active',
    'Gift card': 'false',
    'SEO title': p.title,
    'SEO description': seoDescription(p.descriptionHtml),
    'Google Shopping / Manufacturer part number (MPN)': p.mpn ?? '',
    'Google Shopping / Condition': 'new',
  }
  for (const f of OPTICS_METAFIELDS) {
    productFields[metafieldColumn(f)] = serializeOpticsValue(f.key, optics[f.key])
  }

  const rows: Record<string, string>[] = p.variants.map((v, i) => {
    const row: Record<string, string> = {
      'URL handle': p.handle,
      SKU: v.sku,
      'Variant Barcodes': v.barcode ?? '',
      'Option1 name': optionName,
      'Option1 value': p.options ? (v.optionValue ?? v.title) : 'Default Title',
      Price: v.price,
      'Compare-at price': v.compareAtPrice ?? '',
      'Charge tax': 'true',
      'Inventory tracker': 'shopify',
      'Inventory quantity': String(v.inventoryQuantity),
      'Continue selling when out of stock': cont,
      'Weight value (grams)': v.weightGrams !== undefined ? String(v.weightGrams) : '',
      'Weight unit for display': 'lb',
      'Requires shipping': 'true',
      'Fulfillment service': 'manual',
    }
    if (i === 0) {
      Object.assign(row, productFields)
      const img = p.images[0]
      if (img) {
        row['Product image URL'] = img.url
        row['Image position'] = '1'
        row['Image alt text'] = img.altText
      }
    }
    return row
  })

  p.images.slice(1).forEach((img, i) => {
    rows.push({
      'URL handle': p.handle,
      'Product image URL': img.url,
      'Image position': String(i + 2),
      'Image alt text': img.altText,
    })
  })
  return rows
}

export interface MetafieldDefinition {
  namespace: 'optics'
  key: string
  type: string
  name: string
  validations?: { name: string; value: string }[]
}

export function buildMetafieldDefinitions(): MetafieldDefinition[] {
  return OPTICS_METAFIELDS.map((f) => {
    const d: MetafieldDefinition = { namespace: 'optics', key: f.key, type: f.type, name: f.label }
    const choices = OPTICS_CHOICES[f.key]
    if (choices) d.validations = [{ name: 'choices', value: JSON.stringify(choices) }]
    return d
  })
}
