'use client'
// Browser state for the store: the lazily loaded catalogue, the shopper's rig, compare list and cart.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { catalogueCanChange, CommerceError, getCommerce, type Cart, type CartLineInput } from '@/lib/commerce'
import { track } from '@/components/visits/track'
import { toItem, type StoreItem } from '@/lib/store/item'
import type { OwnGear } from '@/lib/store/own'

/** A small observable value. `snapshot` must return the same reference until something changes. */
function createStore<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set: (v: T) => { value = v; listeners.forEach((l) => l()) },
    subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } },
  }
}

// ---------- Catalogue, fetched once and only when something needs it ----------
let loading: Promise<StoreItem[]> | null = null
const catalogue = createStore<StoreItem[] | null>(null)

export function loadCatalogue(): Promise<StoreItem[]> {
  loading ??= getCommerce().getProducts().then((p) => {
    const items = p.map(toItem)
    catalogue.set(items)
    return items
  }).catch((e) => { loading = null; throw e })
  return loading
}

export function useCatalogue(needed: boolean): StoreItem[] | null {
  const items = useSyncExternalStore(catalogue.subscribe, catalogue.get, () => null)
  useEffect(() => { if (needed) loadCatalogue().catch(() => {}) }, [needed])
  return items
}

/** The product with today's price and stock. The page was built earlier, so this asks Shopify once and corrects what changed. */
export function useLive(item: StoreItem): StoreItem {
  const [live, setLive] = useState<StoreItem | null>(null)
  useEffect(() => {
    if (!catalogueCanChange()) return
    let on = true
    getCommerce().getProduct(item.handle).then((p) => { if (on && p) setLive(toItem(p)) }).catch(() => { /* the built page still stands, and the cart checks again */ })
    return () => { on = false }
  }, [item.handle])
  return useMemo(() => {
    if (live?.handle !== item.handle) return item
    const { price, priceMax, was, optionName, variants, stock } = live
    return { ...item, price, priceMax, was, optionName, variants, stock }
  }, [item, live])
}

// ---------- Lists of handles kept in the browser ----------
interface Rig { handles: string[]; own: OwnGear[] }

const RIG_KEY = 'maxonoptics.rig.v1'
const COMPARE_KEY = 'maxonoptics.compare.v1'
const EMPTY_RIG: Rig = { handles: [], own: [] }
const rig = createStore<Rig>(EMPTY_RIG)
const NONE: string[] = []
const compare = createStore<string[]>(NONE)
let hydrated = false

const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null } }
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* private mode: keep it for this visit only */ } }
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 30) : [])
const isOwn = (v: unknown): v is OwnGear => typeof v === 'object' && v !== null && 'own' in v && 'kind' in v && 'title' in v && 'o' in v && 'x' in v && 'handle' in v

function pull() {
  const r = read(RIG_KEY) as Partial<Rig> | null
  rig.set({ handles: strings(r?.handles), own: Array.isArray(r?.own) ? r.own.filter(isOwn).slice(0, 12) : [] })
  compare.set(strings(read(COMPARE_KEY)).slice(0, 4))
}
function hydrate() {
  if (hydrated || typeof window === 'undefined') return
  hydrated = true
  pull()
  window.addEventListener('storage', (e) => { if (e.key === RIG_KEY || e.key === COMPARE_KEY) pull() })
}

const saveRig = (r: Rig) => { rig.set(r); write(RIG_KEY, r) }
export const rigActions = {
  add: (...handles: string[]) => { hydrate(); const r = rig.get(); saveRig({ ...r, handles: [...new Set([...r.handles, ...handles])] }) },
  remove: (handle: string) => { const r = rig.get(); saveRig({ handles: r.handles.filter((h) => h !== handle), own: r.own.filter((o) => o.handle !== handle) }) },
  addOwn: (o: OwnGear) => { hydrate(); const r = rig.get(); saveRig({ ...r, own: [...r.own, o] }) },
  /** Several things at once, such as the gear from Sky Explorer. What is there already stays. */
  merge: (handles: string[], own: OwnGear[]) => { hydrate(); const r = rig.get(); saveRig({ handles: [...new Set([...r.handles, ...handles])], own: [...r.own, ...own.filter((o) => !r.own.some((x) => x.handle === o.handle))].slice(0, 12) }) },
  replace: (handles: string[]) => { hydrate(); saveRig({ handles: [...new Set(handles)], own: [] }) },
}

export function useRig(): { handles: string[]; own: OwnGear[]; items: StoreItem[]; ready: boolean; count: number } {
  const r = useSyncExternalStore(rig.subscribe, rig.get, () => EMPTY_RIG)
  useEffect(hydrate, [])
  const all = useCatalogue(r.handles.length > 0)
  return useMemo(() => {
    const items = [...r.handles.flatMap((h) => all?.find((i) => i.handle === h) ?? []), ...r.own]
    return { ...r, items, ready: r.handles.length === 0 || all !== null, count: r.handles.length + r.own.length }
  }, [r, all])
}

export function useCompare() {
  const list = useSyncExternalStore(compare.subscribe, compare.get, () => NONE)
  useEffect(hydrate, [])
  return {
    list,
    toggle: (h: string) => {
      hydrate()
      const now = compare.get()
      const next = now.includes(h) ? now.filter((x) => x !== h) : [...now, h].slice(-4)
      compare.set(next)
      write(COMPARE_KEY, next)
    },
    clear: () => { compare.set([]); write(COMPARE_KEY, []) },
  }
}

// ---------- Cart ----------
interface CartState { cart: Cart | null; ready: boolean; busy: boolean; error: string | null; open: boolean; added: string[] }
const START: CartState = { cart: null, ready: false, busy: false, error: null, open: false, added: [] }
const cartStore = createStore<CartState>(START)
const patch = (p: Partial<CartState>) => cartStore.set({ ...cartStore.get(), ...p })
const message = (e: unknown) => (e instanceof CommerceError && e.code === 'USER_ERROR' ? e.message : 'The cart didn\'t update. Check your connection and try again.')

async function run(job: () => Promise<Cart>, done: Partial<CartState> = {}): Promise<boolean> {
  patch({ busy: true, error: null })
  try {
    patch({ cart: await job(), busy: false, ready: true, ...done })
    return true
  } catch (e) {
    patch({ busy: false, error: message(e) })
    // Part of it may have worked, so show what the cart really holds.
    if (e instanceof CommerceError && e.code === 'USER_ERROR') getCommerce().getCart().then((cart) => patch({ cart })).catch(() => {})
    return false
  }
}

let cartLoaded = false
export function loadCart() {
  if (cartLoaded) return
  cartLoaded = true
  getCommerce().getCart().then((cart) => patch({ cart, ready: true })).catch(() => { cartLoaded = false; patch({ ready: true }) })
}

export const cartActions = {
  add: (lines: CartLineInput[], openAfter = true) => run(async () => { const cart = await getCommerce().addToCart(lines); track.added(cart, lines); return cart }, { open: openAfter, added: lines.map((l) => l.merchandiseId) }),
  setQuantity: (id: string, quantity: number) => run(() => (quantity < 1 ? getCommerce().removeCartLines([id]) : getCommerce().updateCartLines([{ id, quantity }]))),
  open: () => patch({ open: true, added: [] }),
  close: () => patch({ open: false }),
}

export function useCart(): CartState {
  const s = useSyncExternalStore(cartStore.subscribe, cartStore.get, () => START)
  // Reading the cart loads the catalogue chunk, so skip it when the browser has no cart at all.
  useEffect(() => {
    let has = true
    try { has = Object.keys(localStorage).some((k) => /^maxonoptics\..*cart/i.test(k)) } catch { /* storage blocked */ }
    if (has) loadCart()
    else if (!cartStore.get().ready) patch({ ready: true })
  }, [])
  return s
}
