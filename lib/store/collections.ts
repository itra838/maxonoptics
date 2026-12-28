import { getCommerce, type Collection } from '@/lib/commerce'
import { PILLARS } from './site'

/** The five parts of the store. Other Shopify collections, such as a sale, get no page of their own here. */
export async function getMainCollections(): Promise<Collection[]> {
  return (await getCommerce().getCollections()).filter((c) => PILLARS.some((p) => p.handle === c.handle))
}
