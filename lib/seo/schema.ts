// Structured data (schema.org) for search engines. Google's rules: mark up only what the page shows and only what is true.
// So sample reviews, ratings and invented products never appear here, and stock appears only when it is real.
import { thumbFor } from '@/lib/articles/thumbs'
import type { Article } from '@/lib/articles/content'
import { hasLiveStock, isConceptStore } from '@/lib/commerce'
import type { Listing, StoreItem } from '@/lib/store/item'
import { RETURN_DAYS } from '@/lib/store/shipping'
import { CONTACT_EMAIL } from '@/lib/store/site'
import type { INTRO_VIDEO } from '@/lib/suite/intro-video'
import type { SuiteTool } from '@/lib/suite/tools'
import { absolute, SITE_NAME, SITE_URL } from './site'

type Ld = Record<string, unknown>
const CONTEXT = 'https://schema.org'
const ORG_ID = `${SITE_URL}/#organization`
const org = { '@type': 'Organization', '@id': ORG_ID, name: SITE_NAME, url: `${SITE_URL}/` }
/** Our dates have no time of day, and Google asks for a time zone: noon UTC is that date everywhere in the US. */
export const isoDate = (day: string) => `${day}T12:00:00Z`

/** The home page only: Google takes the site's name from here. */
export function siteLd(): Ld[] {
  return [
    { '@context': CONTEXT, '@type': 'WebSite', name: SITE_NAME, alternateName: ['Maxon Optics', 'Maxon'], url: `${SITE_URL}/`, publisher: { '@id': ORG_ID } },
    {
      '@context': CONTEXT, ...org, logo: absolute('/brand/maxon-logo-square.png'), email: CONTACT_EMAIL,
      ...(isConceptStore()
        ? { description: 'Free astronomy planning tools and articles based on published research.' }
        : {
            '@type': 'OnlineStore', description: 'Telescopes, mounts, cameras and the parts between them, checked to fit.',
            hasMerchantReturnPolicy: {
              '@type': 'MerchantReturnPolicy', applicableCountry: 'US', returnPolicyCountry: 'US', merchantReturnLink: absolute('/help#returns'),
              returnPolicyCategory: `${CONTEXT}/MerchantReturnFiniteReturnWindow`, merchantReturnDays: RETURN_DAYS,
              returnMethod: `${CONTEXT}/ReturnByMail`, returnFees: `${CONTEXT}/ReturnFeesCustomerResponsibility`,
            },
          }),
    },
  ]
}

export const articleLd = (a: Article): Ld => ({
  '@context': CONTEXT, '@type': 'Article', headline: a.title, description: a.deck, inLanguage: 'en-US',
  mainEntityOfPage: absolute(`/articles/${a.slug}`), image: [absolute(thumbFor(a.slug).url), absolute(`/og/articles/${a.slug}.png`)],
  datePublished: isoDate(a.published), dateModified: isoDate(a.updated ?? a.published),
  author: { ...org, url: absolute('/help#about') }, publisher: org,
  citation: a.sources.map((s) => ({ '@type': 'CreativeWork', name: s.title, url: s.url })),
})

/** No rating, because nobody has rated the tools. Google shows app details in results only with one, but still reads the rest. */
export const toolLd = (t: SuiteTool): Ld => ({
  '@context': CONTEXT, '@type': 'WebApplication', name: `Maxon ${t.name}`, url: absolute(t.href), description: t.description,
  image: absolute(`/og/tools/${t.slug}.png`), applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript',
  isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, publisher: org,
  ...(t.specSheet ? { softwareHelp: { '@type': 'CreativeWork', name: `Maxon ${t.name}: technical specification`, url: absolute(t.specSheet), encodingFormat: 'application/pdf' } } : {}),
})

/** For the page where the video is the main content. The chapters open at their own time through ?t=. */
export const videoLd = (v: typeof INTRO_VIDEO): Ld => ({
  '@context': CONTEXT, '@type': 'VideoObject', name: v.name, description: v.description, inLanguage: 'en-US',
  thumbnailUrl: [absolute(v.share), absolute(v.poster)], uploadDate: v.published, duration: `PT${v.seconds}S`,
  contentUrl: absolute(v.src), url: absolute(v.path), width: v.width, height: v.height, publisher: org, creator: org, isFamilyFriendly: true,
  hasPart: v.chapters.map((c, i) => ({
    '@type': 'Clip', name: c.title, startOffset: c.at, endOffset: v.chapters[i + 1]?.at ?? v.seconds, url: `${absolute(v.path)}?t=${c.at}`,
  })),
})

const STOCK: Record<StoreItem['stock']['mode'], string> = {
  in_stock: 'InStock', more_on_way: 'BackOrder', pre_order: 'PreOrder', built_to_order: 'MadeToOrder', sold_out: 'OutOfStock',
}

/** Null for an invented product. Real ones get price and photo, and stock once it comes from the live store. */
export function productLd(item: StoreItem, listing: Listing): Ld | null {
  if (item.placeholder) return null
  const url = absolute(`/products/${item.handle}`)
  const v = item.variants.find((x) => x.stock.canBuy) ?? item.variants[0]
  return {
    '@context': CONTEXT, '@type': 'Product', name: item.title, url, description: listing.intro,
    brand: { '@type': 'Brand', name: item.vendor }, ...(v.sku && { sku: v.sku }),
    // `small` marks a stand-in photo of similar gear, which must not be passed off as the product.
    ...(item.image && !item.image.small && { image: [absolute(item.image.url)] }),
    offers: {
      '@type': 'Offer', url, price: v.price.toFixed(2), priceCurrency: 'USD', itemCondition: `${CONTEXT}/NewCondition`, seller: { '@id': ORG_ID },
      ...(hasLiveStock() && { availability: `${CONTEXT}/${STOCK[v.stock.mode]}` }),
      ...(item.o.final_sale === true && { hasMerchantReturnPolicy: { '@type': 'MerchantReturnPolicy', applicableCountry: 'US', returnPolicyCategory: `${CONTEXT}/MerchantReturnNotPermitted` } }),
    },
    additionalProperty: listing.specs.filter((s) => s.label).map((s) => ({ '@type': 'PropertyValue', name: s.label, value: s.value })),
  }
}
