// Shopify Storefront GraphQL-aligned types. See docs/superpowers/specs/2026-12-21-phase1-commerce-adapter-design.md §4.
// Any edit here must update providers/local.ts, providers/shopify.ts and scripts/export-shopify-csv.ts.

export type ShopifyMetafieldType =
  | 'single_line_text_field'
  | 'number_integer'
  | 'number_decimal'
  | 'boolean'
  | 'list.single_line_text_field'

export type InventoryStatusMode = 'in_stock' | 'more_on_way' | 'pre_order' | 'built_to_order'

export type OpticsKey =
  | 'optical_design'
  | 'aperture_mm'
  | 'focal_length_mm'
  | 'focal_ratio'
  | 'ota_weight_lbs'
  | 'payload_no_cw_lbs'
  | 'payload_with_cw_lbs'
  | 'head_weight_lbs'
  | 'mount_drive'
  | 'backfocus_required_mm'
  | 'flange_distance_mm'
  | 'optical_path_length_mm'
  | 'thread_interface'
  | 'filter_thickness_mm'
  | 'bandpass_nm'
  | 'camera_type'
  | 'cooling'
  | 'sensor_model'
  | 'pixel_size_um'
  | 'solar_wavelength'
  | 'compatible_optics'
  | 'max_refractor_aperture_mm'
  | 'battery_capacity_wh'
  | 'battery_un_number'
  | 'final_sale'
  | 'inventory_status_mode'
  | 'inventory_eta'
  | 'image_circle_mm'
  | 'sensor_width_mm'
  | 'sensor_height_mm'
  | 'dovetail'
  | 'saddle'
  | 'power_volts'
  | 'power_amps'
  | 'power_output_amps'
  | 'power_source'
  | 'telescope_connection'
  | 'magnification'
  | 'filter_sizes'
  | 'eyepiece_focal_lengths_mm'
  | 'apparent_field_deg'
  | 'barrel_sizes'
  | 'thread_end_1'
  | 'thread_end_2'
  | 'ring_lengths_mm'
  | 'tripod_included'
  | 'in_the_box'
  | 'safety_note'
  | 'best_seller_rank'
  | 'home_pick_rank'

type NumberKeys =
  | 'aperture_mm' | 'focal_length_mm' | 'focal_ratio' | 'ota_weight_lbs' | 'payload_no_cw_lbs'
  | 'payload_with_cw_lbs' | 'head_weight_lbs' | 'flange_distance_mm' | 'optical_path_length_mm' | 'filter_thickness_mm'
  | 'bandpass_nm' | 'pixel_size_um' | 'max_refractor_aperture_mm' | 'battery_capacity_wh'
  | 'image_circle_mm' | 'sensor_width_mm' | 'sensor_height_mm' | 'power_volts' | 'power_amps' | 'power_output_amps'
  | 'magnification' | 'apparent_field_deg' | 'best_seller_rank' | 'home_pick_rank'

type ListKeys =
  | 'thread_interface' | 'dovetail' | 'saddle' | 'filter_sizes' | 'eyepiece_focal_lengths_mm' | 'barrel_sizes' | 'ring_lengths_mm' | 'in_the_box'

export type OpticsValue<K extends OpticsKey> = K extends NumberKeys
  ? number
  : K extends ListKeys
    ? string[]
    : K extends 'final_sale' | 'tripod_included'
      ? boolean
      : K extends 'inventory_status_mode'
        ? InventoryStatusMode
        : string

export type OpticsSpecs = Partial<{ [K in OpticsKey]: OpticsValue<K> }>

export interface Money {
  amount: string
  currencyCode: 'USD'
}

export interface Image {
  url: string
  altText: string | null
  width?: number
  height?: number
}

export interface Metafield {
  namespace: 'optics'
  key: OpticsKey
  type: ShopifyMetafieldType
  value: string
}

export interface ProductVariant {
  id: string
  title: string
  sku: string | null
  barcode: string | null
  availableForSale: boolean
  currentlyNotInStock: boolean
  quantityAvailable: number | null
  weight: number | null
  weightUnit: 'GRAMS' | 'KILOGRAMS' | 'OUNCES' | 'POUNDS'
  selectedOptions: { name: string; value: string }[]
  price: Money
  compareAtPrice: Money | null
  image: Image | null
}

export interface PriceRange {
  minVariantPrice: Money
  maxVariantPrice: Money
}

export interface Product {
  id: string
  handle: string
  title: string
  vendor: string
  productType: string
  descriptionHtml: string
  tags: string[]
  options: { name: string; values: string[] }[]
  priceRange: PriceRange
  compareAtPriceRange: PriceRange
  featuredImage: Image | null
  images: { nodes: Image[] }
  variants: { nodes: ProductVariant[] }
  collections: { nodes: { handle: string; title: string }[] }
  metafields: (Metafield | null)[]
  /** Not a Storefront field: parsed once by the provider so UI never parses strings. */
  optics: OpticsSpecs
}

export interface Collection {
  id: string
  handle: string
  title: string
  description: string
  image: Image | null
  products?: { nodes: Product[] }
}

export interface Attribute {
  key: string
  value: string
}

export interface CartMerchandise extends ProductVariant {
  product: { id: string; handle: string; title: string; vendor: string; optics: OpticsSpecs }
}

export interface CartLine {
  id: string
  quantity: number
  attributes: Attribute[]
  merchandise: CartMerchandise
  cost: { totalAmount: Money }
}

export interface CartLineInput {
  merchandiseId: string
  quantity: number
  attributes?: Attribute[]
}

export interface Cart {
  id: string
  checkoutUrl: string
  totalQuantity: number
  attributes: Attribute[]
  lines: { nodes: CartLine[] }
  cost: { subtotalAmount: Money; totalAmount: Money }
}
