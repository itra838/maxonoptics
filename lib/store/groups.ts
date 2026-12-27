// Ready kits for schools, libraries, clubs and places that host guests. A kit only shows when every part is on sale.
import type { ItemVariant, StoreItem } from './item'

interface KitDef { id: string; name: string; who: string; text: string; parts: { handle: string; variant?: string; quantity: number; why: string }[] }
export const KITS: KitDef[] = [
  {
    id: 'classroom-sun', name: 'Classroom Sun kit', who: 'For a class of up to 25',
    text: 'Science that works during school hours. Everyone looks through a certified filter at the same time, and small groups take turns with the binoculars to find sunspots.',
    parts: [
      { handle: 'osterfell-eclipse-viewers', variant: '25 Pack', quantity: 1, why: 'One for every student' },
      { handle: 'osterfell-solar-binoculars-10-42', quantity: 3, why: 'For groups to share' },
    ],
  },
  {
    id: 'library-loan', name: 'Library loan kit', who: 'One telescope to lend out',
    text: 'A telescope that goes home with a family and works the same evening. It stands on a table, and the eyepieces and finder come with it.',
    parts: [
      { handle: 'tarnfield-tabletop-114-dobsonian', quantity: 1, why: 'Simple to use, with nothing to plug in' },
      { handle: 'brackwater-padded-telescope-case', variant: 'Medium (28 in)', quantity: 1, why: 'For the trip home and back' },
      { handle: 'brackwater-red-headlamp', quantity: 1, why: 'To read the guide in the dark' },
    ],
  },
  {
    id: 'guest-night', name: 'Star night kit', who: 'For clubs, hotels and campsites',
    text: 'Two ways to show a group the sky. One guest looks through the big telescope while the smart telescope puts a galaxy on a tablet for the rest of the line.',
    parts: [
      { handle: 'tarnfield-classic-8in-dobsonian', quantity: 1, why: 'The Moon, planets and star clusters, by eye' },
      { handle: 'velmora-zoom-eyepiece-8-24-mm', quantity: 1, why: 'Change the power without changing eyepieces' },
      { handle: 'velmora-scout-60-smart-telescope', quantity: 1, why: 'Galaxies in color, on any tablet' },
      { handle: 'brackwater-red-headlamp', quantity: 2, why: 'For the people running the evening' },
    ],
  },
]

export interface Kit extends Omit<KitDef, 'parts'> { parts: { item: StoreItem; variant: ItemVariant; quantity: number; why: string }[]; total: number }

export function buildKits(catalogue: StoreItem[]): Kit[] {
  return KITS.flatMap((k) => {
    const parts = k.parts.flatMap((p) => {
      const item = catalogue.find((i) => i.handle === p.handle)
      const variant = item && (p.variant ? item.variants.find((v) => v.title === p.variant) : item.variants.find((v) => v.stock.canBuy))
      return item && variant?.stock.canBuy ? [{ item, variant, quantity: p.quantity, why: p.why }] : []
    })
    if (parts.length !== k.parts.length) return []
    return [{ ...k, parts, total: Math.round(parts.reduce((t, p) => t + p.variant.price * p.quantity, 0) * 100) / 100 }]
  })
}
