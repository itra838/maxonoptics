import type { Cart, CartLineInput, Collection, Product } from './types'

export type CommerceErrorCode = 'NOT_FOUND' | 'USER_ERROR' | 'NETWORK' | 'CONFIG'

export class CommerceError extends Error {
  code: CommerceErrorCode
  constructor(message: string, code: CommerceErrorCode) {
    super(message)
    this.name = 'CommerceError'
    this.code = code
  }
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export interface CommerceProvider {
  getCollections(): Promise<Collection[]>
  getCollection(handle: string, opts?: { first?: number }): Promise<Collection | null>
  getProducts(opts?: { collection?: string; query?: string; first?: number }): Promise<Product[]>
  getProduct(handle: string): Promise<Product | null>
  getProductBySku(sku: string): Promise<Product | null> // for <ProductEmbed sku>
  getCart(): Promise<Cart | null>
  addToCart(lines: CartLineInput[]): Promise<Cart> // { merchandiseId, quantity, attributes? }
  updateCartLines(lines: { id: string; quantity: number }[]): Promise<Cart> // quantity <= 0 removes
  removeCartLines(lineIds: string[]): Promise<Cart>
  getCheckoutUrl(): Promise<string | null>
}
