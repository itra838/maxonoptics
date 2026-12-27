import { describe, expect, it } from 'vitest'
import { createCommerce } from '@/lib/commerce'
import { toItem, type StoreItem } from '@/lib/store/item'
import { buildSetups } from '@/lib/store/setups'
import { rigFillers } from '@/lib/store/advice'
import { FREIGHT_RATE, OVERSIZE_RATE, quoteShipping, rigOffer, shippingFee, shippingLine } from '@/lib/store/shipping'

const all = (await createCommerce({}).getProducts()).map(toItem)
const get = (h: string): StoreItem => {
  const i = all.find((x) => x.handle === h)
  if (!i) throw new Error(h)
  return i
}
const LB = 453.592
const ship = (pounds: number, quantity = 1) => ({ grams: pounds * LB, quantity })

describe('shipping estimate', () => {
  it('prices small orders by total weight', () => {
    expect(quoteShipping([ship(0.5)], 20)).toMatchObject({ total: 5.95, toFree: 55 })
    expect(quoteShipping([ship(0.5, 3)], 60).total).toBe(11.95)
    expect(quoteShipping([ship(30, 2)], 60).total).toBe(59.9)
  })
  it('ships parcels free from the threshold, but not oversize or freight', () => {
    expect(quoteShipping([ship(12)], 75)).toMatchObject({ total: 0, toFree: null })
    expect(quoteShipping([ship(12), ship(60)], 900).total).toBe(OVERSIZE_RATE)
    expect(quoteShipping([ship(150, 2)], 7000).total).toBe(2 * FREIGHT_RATE)
  })
  it('does not offer free parcels when the only item is oversize', () => {
    expect(quoteShipping([ship(60)], 50).toFree).toBeNull()
  })
  it('is free on everything with the rig offer, and on an empty cart', () => {
    expect(quoteShipping([ship(150), ship(2)], 4000, true).total).toBe(0)
    expect(quoteShipping([], 0).total).toBe(0)
  })
  it('says the same on every product page', () => {
    expect(all.every((i) => i.variants.every((v) => v.grams))).toBe(true)
    expect(shippingLine(18.95, 50)).toContain('$5.95')
    expect(shippingLine(1499, 1500)).toBe('Ships free.')
    expect(shippingLine(4299, get('drexmoor-eq8-observatory-mount').variants[0].grams)).toContain('freight')
  })
})

describe('complete rig offer', () => {
  it('is earned by every complete setup', () => {
    for (const s of buildSetups(all)) expect(rigOffer(s.parts.map((p) => p.item), s.total), s.slug).toEqual({ earned: true, next: null })
  })
  it('names the next step, and nothing for a cart of accessories', () => {
    const mount = get('drexmoor-harmonic-h15')
    expect(rigOffer([mount], 1699).next).toBe('Add 2 more different parts')
    expect(rigOffer([mount, mount], 3398).earned).toBe(false)
    expect(rigOffer([get('lumenwick-duoband-7-nm-filter')], 900)).toEqual({ earned: false, next: null })
  })
  it('is not earned while two parts clash', () => {
    const items = ['velmora-vt-130-f-7-apo-triplet', 'drexmoor-eq3-manual-equatorial-mount', 'brackwater-red-headlamp'].map(get)
    expect(rigOffer(items, 3700)).toEqual({ earned: false, next: 'Swap the parts that clash' })
  })
})

describe('extras that cancel the shipping fee', () => {
  const dob = get('tarnfield-classic-8in-dobsonian')
  const v = dob.variants[0]
  it('are named for a big telescope, cost less than the fee, and earn the offer', () => {
    const fee = shippingFee(v.price, v.grams)
    expect(fee).toBe(OVERSIZE_RATE)
    const f = rigFillers([dob], v.price, fee, all)
    expect(f).toHaveLength(2)
    const added = f.reduce((t, p) => t + p.price, 0)
    expect(added).toBeLessThan(fee)
    expect(rigOffer([dob, ...f.map((p) => get(p.handle))], v.price + added).earned).toBe(true)
  })
  it('stay away when shipping is free, when they would cost more, or when the shopper has them', () => {
    expect(rigFillers([dob], v.price, 0, all)).toEqual([])
    expect(rigFillers([dob], v.price, 5, all)).toEqual([])
    expect(rigFillers([dob], 300, OVERSIZE_RATE, all)).toEqual([])
    expect(rigFillers([dob], v.price, OVERSIZE_RATE, all, [get('brackwater-red-headlamp')]).map((p) => p.handle)).not.toContain('brackwater-red-headlamp')
  })
})
