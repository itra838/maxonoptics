'use client'
// Sends what a visitor does to Shopify's dashboard: pages, products, collections, searches and cart additions.
// Nothing loads, and every call does nothing, when the store does not count visits.
import { useSyncExternalStore } from 'react'
import { hidePrivate } from '@/lib/suite/private-address'
import { countsVisits, loadVisits, type Cart, type CartLineInput, type Consent } from '@/lib/commerce'

type Visits = NonNullable<Awaited<ReturnType<typeof loadVisits>>>

let consent: Consent | null = null
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
/** What the visitor may or must choose. Null until Shopify has said which rules apply. */
export const useConsent = () => useSyncExternalStore(subscribe, () => consent, () => null)

let visits: Promise<Visits | null> | undefined
/** Waits until the page has settled, so counting never slows it down. Earlier events wait in line. */
const start = () => (visits ??= new Promise<void>((go) => {
  window.addEventListener('hashchange', hidePrivate)
  if ('requestIdleCallback' in window) window.requestIdleCallback(() => go(), { timeout: 3000 })
  else setTimeout(go, 1200)
}).then(() => loadVisits((c) => { consent = c; listeners.forEach((l) => l()) })).catch(() => null))

const publish: Visits['publish'] = (event, payload) => {
  if (!countsVisits()) return
  hidePrivate()
  // Again right before sending, and when Shopify sends later, after a yes: a link may have been opened meanwhile.
  start().then((v) => { hidePrivate(); v?.publish(event, payload) })
}

export interface SeenProduct { id: string; title: string; vendor: string; variantId: string; variantTitle: string; price: number; sku: string | null }

export const track = {
  page: () => publish('page_viewed', {}),
  product: ({ price, ...p }: SeenProduct) => publish('product_viewed', { products: [{ ...p, price: { amount: price.toFixed(2), currencyCode: 'USD' }, quantity: 1 }] }),
  collection: (c: { id: string; handle: string }) => publish('collection_viewed', { collection: c }),
  search: (searchTerm: string) => publish('search_viewed', { searchTerm }),
  /** One event for each thing just put in the cart. */
  added(cart: Cart, added: CartLineInput[]) {
    for (const { merchandiseId, quantity } of added) {
      const line = cart.lines.nodes.find((l) => l.merchandise.id === merchandiseId)
      if (!line) continue
      const { id, title, price, sku, product } = line.merchandise
      publish('product_added_to_cart', {
        cart: { id: cart.id, updatedAt: new Date().toISOString(), lines: { nodes: [] } }, prevCart: null,
        currentLine: { id: line.id, quantity, merchandise: { id, title, price, sku, product: { id: product.id, title: product.title, vendor: product.vendor, handle: product.handle } } },
      })
    }
  },
}

export const chooseCounting = async (yes: boolean) => (await visits)?.choose(yes) ?? false
