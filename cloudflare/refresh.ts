// The hourly check: are the pages still built from what is in Shopify now? If not, ask Cloudflare for a new build.
import { catalogueVersion } from '../lib/commerce/catalogue-version'
import type { Assets } from './video'

export interface Env {
  ASSETS: Assets
  NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN?: string
  NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN?: string
  /** A secret: whoever has this address can start builds. Without it the check does nothing. */
  DEPLOY_HOOK_URL?: string
}

export const shopOf = (env: Env) => ({ domain: env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN ?? '', token: env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN ?? '' })

/** Says what it did, for the Worker's log. Any failure leaves the site as it is, and the next hour tries again. */
export async function rebuildIfBehind(env: Env, read = catalogueVersion, doFetch: typeof fetch = fetch): Promise<string> {
  if (!env.DEPLOY_HOOK_URL) return 'off: no DEPLOY_HOOK_URL'
  const file = await env.ASSETS.fetch(new Request('https://assets.local/catalogue-version.txt'))
  if (!file.ok) return 'skipped: these pages were not built from Shopify'
  const built = (await file.text()).trim()
  let now: string
  try {
    now = await read(shopOf(env))
  } catch (e) {
    return `skipped: ${e instanceof Error ? e.message : 'Shopify did not answer'}`
  }
  if (now === built) return 'up to date'
  const res = await doFetch(env.DEPLOY_HOOK_URL, { method: 'POST' })
  return res.ok ? 'changed in Shopify: new build started' : `changed in Shopify, but the build did not start (HTTP ${res.status})`
}
