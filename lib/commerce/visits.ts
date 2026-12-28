// Visits, product views and cart additions for the dashboard in Shopify's admin. Browser only.
// Shopify's own scripts do the counting. They ask Shopify which rules apply where the visitor is, and send nothing
// until those rules, or the visitor, allow it. Loaded on demand through visits in ./index.
import { getShopifyScriptTags, type AnalyticsEventMap, type StorefrontAnalytics } from '@shopify/hydrogen'

export interface VisitsConfig { shopId: string; domain: string }

interface CustomerPrivacy {
  consentStatus?: string
  shouldShowGDPRBanner?: () => boolean
  shouldShowBanner?: () => boolean
  analyticsProcessingAllowed?: () => boolean
  setTrackingConsent?: (choice: Record<string, boolean>, done: (e?: { error?: string } | null) => void) => void
}
interface ShopifyWindow { Shopify?: { analytics?: StorefrontAnalytics; customerPrivacy?: CustomerPrivacy } }

/** ask: the visitor must choose first. choice: the visitor may change an earlier choice. free: no question needed here. */
export interface Consent { ask: boolean; choice: boolean; counted: boolean }

/** Only these of Shopify's tags are used. The rest serves features this store does not have. */
const TAGS = ['shopify-global-bootstrap', 'shopify-analytics-bus', 'shopify-consent', 'shopify-storefront-analytics']
const SETTLED = ['consentTrackingApiLoaded', 'visitorConsentCollected']

const shopify = () => (window as unknown as ShopifyWindow).Shopify

export function startVisits({ shopId, domain }: VisitsConfig, onConsent: (c: Consent) => void) {
  if (!shopify()?.analytics) {
    const report = () => {
      const p = shopify()?.customerPrivacy
      if (p?.consentStatus !== 'loaded') return
      onConsent({ ask: p.shouldShowGDPRBanner?.() ?? false, choice: p.shouldShowBanner?.() ?? false, counted: p.analyticsProcessingAllowed?.() ?? false })
    }
    for (const name of SETTLED) document.addEventListener(name, report)
    const { scripts } = getShopifyScriptTags({
      shop: { shopId, storefrontId: '0', myshopifyDomain: domain },
      i18n: { country: 'US', language: 'EN', currency: 'USD' },
      analytics: { channel: 'headless' },
      consent: { mode: 'no-banner' }, // the question is our own, see components/store/VisitNotice
    })
    for (const tag of scripts) {
      if (!TAGS.includes(tag.attributes?.id ?? '')) continue
      const el = document.createElement('script')
      for (const [k, v] of Object.entries(tag.attributes ?? {})) if (v !== false) el.setAttribute(k, v === true ? '' : String(v))
      if (tag.innerHTML) el.text = tag.innerHTML
      document.head.append(el)
    }
  }
  return {
    publish<E extends keyof AnalyticsEventMap>(event: E, payload: AnalyticsEventMap[E]) {
      // The payload is optional only for page views, which TypeScript cannot see through the generic.
      (shopify()?.analytics?.publish as ((e: E, p: AnalyticsEventMap[E]) => void) | undefined)?.(event, payload)
    },
    choose(counted: boolean): Promise<boolean> {
      return new Promise((resolve) => {
        const p = shopify()?.customerPrivacy
        if (!p?.setTrackingConsent) return resolve(false)
        p.setTrackingConsent({ analytics: counted, marketing: false, preferences: false, sale_of_data: false }, (e) => resolve(!e?.error))
      })
    },
  }
}
