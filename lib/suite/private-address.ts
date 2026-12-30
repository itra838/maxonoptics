// Some addresses hold things that are nobody else's business: a shared plan with its notes, the notes on a spacer, the
// target of someone's photo. Shopify's visit counter always reads the page's address, so before anything is counted
// these are moved out of it and kept in this tab. The tools read them from here instead of from the address.
import { TOOLS } from '@/lib/store/site'

const KEY = 'maxon.address.v1'
const SKY = TOOLS.find((t) => t.id === 'sky')!.href
const BACKFOCUS = TOOLS.find((t) => t.id === 'backfocus')!.href

export interface Address { path: string; search: string; hash: string }

/** The same address without its private parts. */
export function publicAddress({ path, search, hash }: Address): Address {
  const at = path.replace(/\/+$/, '')
  if (at === SKY) return { path, search: new URLSearchParams(search).get('frame') === '1' ? '' : search, hash: /(?:^#?|&)plan=/.test(hash) ? '' : hash }
  // "_o." starts the notes of a part, see lib/backfocus/permalink.ts. An underscore inside a text is written differently.
  if (at === BACKFOCUS) return { path, search: search.replace(/(?:_|%5F)o(?:\.|%2E)[^_&]*/gi, ''), hash }
  return { path, search, hash }
}

/** Fallback for browsers that block storage. */
let memory: Address | null = null

function kept(): Address | null {
  if (memory) return memory
  try {
    const a = JSON.parse(window.sessionStorage.getItem(KEY) ?? 'null') as Partial<Address> | null
    return a && typeof a.path === 'string' && typeof a.search === 'string' && typeof a.hash === 'string' ? (a as Address) : null
  } catch {
    return null
  }
}
function keep(a: Address | null) {
  memory = a
  try {
    if (a) window.sessionStorage.setItem(KEY, JSON.stringify(a))
    else window.sessionStorage.removeItem(KEY)
  } catch {
    // Blocked: it is remembered until the page is closed.
  }
}

const shown = (): Address => ({ path: window.location.pathname, search: window.location.search, hash: window.location.hash })

/** Shows an address without its private parts and keeps the whole of it for the tool. */
export function showAddress(a: Address) {
  const pub = publicAddress(a)
  if (pub.search !== a.search || pub.hash !== a.hash) keep(a)
  else if (kept()?.path === a.path) keep(null)
  window.history.replaceState(null, '', pub.path + pub.search + pub.hash)
}

/** Call before anything reads the address for counting. Does nothing when there is nothing private in it. */
export function hidePrivate() {
  const a = shown(), pub = publicAddress(a)
  if (pub.search !== a.search || pub.hash !== a.hash) showAddress(a)
}

/** The address as it was opened, private parts included. */
export function fullAddress(): Address {
  const a = shown(), k = kept()
  if (!k || k.path !== a.path) return a
  const pub = publicAddress(k)
  return pub.search === a.search && pub.hash === a.hash ? k : a
}
