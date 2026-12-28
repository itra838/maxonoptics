// Hand-picked products, read from two number fields on the product: Best Seller Rank (1 comes first in its own part of
// the store) and Homepage Pick Rank. The concept store has no sales, so wherever these show, BEST_SELLER_NOTE shows too.
import type { StoreItem } from './item'

export const BEST_SELLER_NOTE = 'Sample picks. A concept store has no sales to rank yet.'

const ranked = (all: StoreItem[], key: 'best_seller_rank' | 'home_pick_rank') =>
  all.filter((i) => i.o[key] !== undefined && i.stock.canBuy).sort((a, b) => a.o[key]! - b.o[key]!).slice(0, 5)

/** Up to five best sellers of one part of the store. */
export const bestSellers = (all: StoreItem[], pillar: string) => ranked(all.filter((i) => i.pillar === pillar), 'best_seller_rank')

/** The homepage row: one familiar pick from each part of the store. */
export const homePicks = (all: StoreItem[]) => ranked(all, 'home_pick_rank')
