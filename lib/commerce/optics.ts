import { fromCents, toCents } from './money'
import type {
  Attribute, Cart, CartLine, InventoryStatusMode, Metafield, Money, OpticsKey, OpticsSpecs,
  Product, ProductVariant, ShopifyMetafieldType,
} from './types'

const T = {
  text: 'single_line_text_field',
  int: 'number_integer',
  dec: 'number_decimal',
  bool: 'boolean',
  list: 'list.single_line_text_field',
} as const

export const OPTICS_METAFIELDS: readonly { key: OpticsKey; type: ShopifyMetafieldType; label: string }[] = [
  { key: 'optical_design', type: T.text, label: 'Optical Design' },
  { key: 'aperture_mm', type: T.int, label: 'Aperture (mm)' },
  { key: 'focal_length_mm', type: T.int, label: 'Focal Length (mm)' },
  { key: 'focal_ratio', type: T.dec, label: 'Focal Ratio' },
  { key: 'ota_weight_lbs', type: T.dec, label: 'OTA Weight (lbs)' },
  { key: 'payload_no_cw_lbs', type: T.dec, label: 'Payload Without Counterweight (lbs)' },
  { key: 'payload_with_cw_lbs', type: T.dec, label: 'Payload With Counterweight (lbs)' },
  { key: 'head_weight_lbs', type: T.dec, label: 'Head Weight (lbs)' },
  { key: 'mount_drive', type: T.text, label: 'Mount Drive' },
  { key: 'backfocus_required_mm', type: T.text, label: 'Backfocus Required (mm)' },
  { key: 'flange_distance_mm', type: T.dec, label: 'Flange Distance (mm)' },
  { key: 'optical_path_length_mm', type: T.dec, label: 'Optical Path Length (mm)' },
  { key: 'thread_interface', type: T.list, label: 'Thread Interface' },
  { key: 'filter_thickness_mm', type: T.dec, label: 'Filter Thickness (mm)' },
  { key: 'bandpass_nm', type: T.dec, label: 'Bandpass (nm)' },
  { key: 'camera_type', type: T.text, label: 'Camera Type' },
  { key: 'cooling', type: T.text, label: 'Cooling' },
  { key: 'sensor_model', type: T.text, label: 'Sensor Model' },
  { key: 'pixel_size_um', type: T.dec, label: 'Pixel Size (um)' },
  { key: 'solar_wavelength', type: T.text, label: 'Solar Wavelength' },
  { key: 'compatible_optics', type: T.text, label: 'Compatible Optics' },
  { key: 'max_refractor_aperture_mm', type: T.int, label: 'Max Refractor Aperture (mm)' },
  { key: 'battery_capacity_wh', type: T.dec, label: 'Battery Capacity (Wh)' },
  { key: 'battery_un_number', type: T.text, label: 'Battery UN Number' },
  { key: 'final_sale', type: T.bool, label: 'Final Sale' },
  { key: 'inventory_status_mode', type: T.text, label: 'Inventory Status Mode' },
  { key: 'inventory_eta', type: T.text, label: 'Inventory ETA' },
]

const REGISTRY = new Map(OPTICS_METAFIELDS.map((f) => [f.key as string, f]))
const MODES: readonly string[] = ['in_stock', 'more_on_way', 'pre_order', 'built_to_order']

export function parseOpticsMetafields(mfs: (Metafield | null)[]): OpticsSpecs {
  const out: Record<string, unknown> = {}
  for (const mf of mfs) {
    if (!mf) continue
    const def = REGISTRY.get(mf.key)
    if (!def) continue
    const raw = mf.value
    switch (def.type) {
      case 'number_integer':
      case 'number_decimal': {
        const n = raw.trim() === '' ? NaN : Number(raw)
        if (Number.isFinite(n)) out[def.key] = n
        break
      }
      case 'boolean':
        if (raw === 'true' || raw === 'false') out[def.key] = raw === 'true'
        break
      case 'list.single_line_text_field':
        try {
          const arr: unknown = JSON.parse(raw)
          if (Array.isArray(arr) && arr.every((x) => typeof x === 'string')) out[def.key] = arr
        } catch {
          /* malformed list: omit */
        }
        break
      default:
        if (def.key === 'inventory_status_mode' && !MODES.includes(raw)) break
        out[def.key] = raw
    }
  }
  return out as OpticsSpecs
}

export function serializeOpticsValue(_key: OpticsKey, v: unknown): string {
  if (v === undefined || v === null) return ''
  if (Array.isArray(v)) return v.join('; ')
  return String(v)
}

export interface InventoryStatus {
  mode: InventoryStatusMode | 'sold_out'
  label: string
  purchasable: boolean
  requiresDelayConsent: boolean
}

export function getInventoryStatus(product: Pick<Product, 'optics'>, variant: ProductVariant): InventoryStatus {
  const mode = product.optics.inventory_status_mode ?? 'in_stock'
  const eta = product.optics.inventory_eta
  const qty = variant.quantityAvailable
  switch (mode) {
    case 'in_stock':
      if (qty !== null && qty <= 0) {
        return { mode: 'sold_out', label: 'Out of Stock', purchasable: false, requiresDelayConsent: false }
      }
      return {
        mode,
        label: `In Stock${qty !== null ? ` (${qty} Available)` : ''} — Ships Same/Next Business Day`,
        purchasable: true,
        requiresDelayConsent: false,
      }
    case 'more_on_way':
      return { mode, label: eta ? `More On The Way (Est. ${eta})` : 'More On The Way', purchasable: true, requiresDelayConsent: true }
    case 'pre_order':
      return { mode, label: 'Pre-Order — Subject to Tariff & Manufacturer Price Confirmation', purchasable: true, requiresDelayConsent: true }
    case 'built_to_order':
      return { mode, label: `Built to Order (Est. ${eta || '4–8 Weeks'})`, purchasable: true, requiresDelayConsent: true }
  }
}

export interface ComplianceFlags {
  hazmatGroundOnly: boolean
  unNumber: string | null
  refractorsOnly: { maxApertureMm: number } | null
  finalSale: boolean
}

export const FINAL_SALE_LABEL = 'Final Sale / Non-Returnable'

export function refractorsOnlyBanner(maxApertureMm: number): string {
  return `REFRACTORS ONLY (≤${maxApertureMm}mm) — NEVER USE ON REFLECTORS OR SCTs`
}

export function getComplianceFlags(optics: OpticsSpecs): ComplianceFlags {
  return {
    hazmatGroundOnly: (optics.battery_capacity_wh ?? 0) > 100,
    unNumber: optics.battery_un_number ?? null,
    refractorsOnly:
      optics.max_refractor_aperture_mm !== undefined ? { maxApertureMm: optics.max_refractor_aperture_mm } : null,
    finalSale: optics.final_sale === true,
  }
}

export function deriveCartAttributes(lines: CartLine[]): Attribute[] {
  const finalSale: string[] = []
  let ground = false
  let consent = false
  for (const l of lines) {
    const optics = l.merchandise.product.optics
    if (getComplianceFlags(optics).hazmatGroundOnly) ground = true
    const mode = optics.inventory_status_mode ?? 'in_stock'
    if (mode !== 'in_stock') consent = true
    const sku = l.merchandise.sku
    if (optics.final_sale === true && sku && !finalSale.includes(sku)) finalSale.push(sku)
  }
  return [
    { key: '_ship_country', value: 'US' },
    { key: '_ground_only', value: String(ground) },
    { key: '_final_sale_skus', value: finalSale.join(',') },
    { key: '_requires_delay_consent', value: String(consent) },
  ]
}

export interface ShippingSummary {
  usOnly: true
  groundOnly: boolean
  freeShippingThreshold: Money | null
  amountToFreeShipping: Money | null
}

export function getShippingSummary(cart: Cart, thresholdUsd: string | undefined): ShippingSummary {
  const groundOnly = cart.lines.nodes.some((l) => getComplianceFlags(l.merchandise.product.optics).hazmatGroundOnly)
  let thresholdCents = -1
  try {
    thresholdCents = toCents((thresholdUsd ?? '').trim())
  } catch {
    /* invalid or empty: treated as unset */
  }
  if (thresholdCents < 0) {
    return { usOnly: true, groundOnly, freeShippingThreshold: null, amountToFreeShipping: null }
  }
  const threshold = fromCents(thresholdCents)
  const remaining = Math.max(0, toCents(threshold) - toCents(cart.cost.subtotalAmount))
  return { usOnly: true, groundOnly, freeShippingThreshold: threshold, amountToFreeShipping: fromCents(remaining) }
}
