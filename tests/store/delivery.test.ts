import { describe, expect, it } from 'vitest'
import { arrival, cartDeliveryLine, deliveryLine } from '@/lib/store/delivery'
import type { Stock } from '@/lib/store/item'

const stock = (mode: Stock['mode'], detail: string | null = null): Stock => ({ mode, detail, label: '', canBuy: true })
const HEAVY = 150 * 453.592

describe('arrival dates', () => {
  it('leaves the same day until 1 pm Eastern on a business day', () => {
    expect(arrival(false, new Date('2027-03-02T17:59:00Z'))).toEqual({ leaves: 'today', arrives: 'Mar 3 to 9' }) // 12:59 pm
    expect(arrival(false, new Date('2027-03-02T18:00:00Z'))).toEqual({ leaves: 'tomorrow', arrives: 'Mar 4 to 10' }) // 1 pm
    expect(arrival(false, new Date('2027-07-07T16:59:00Z')).leaves).toBe('today') // summer time
    expect(arrival(false, new Date('2027-07-07T17:00:00Z')).leaves).toBe('tomorrow')
  })
  it('goes by the date in the East, not the shopper\'s', () => {
    expect(arrival(false, new Date('2027-03-03T03:00:00Z')).leaves).toBe('tomorrow') // still Tuesday evening there
  })
  it('skips weekends and carrier holidays', () => {
    expect(arrival(false, new Date('2027-03-05T20:00:00Z'))).toEqual({ leaves: 'Monday, Mar 8', arrives: 'Mar 9 to 15' })
    expect(arrival(false, new Date('2026-12-31T15:00:00Z'))).toEqual({ leaves: 'today', arrives: 'Jan 4 to 8' })
    expect(arrival(false, new Date('2026-11-25T20:00:00Z')).leaves).toBe('Friday, Nov 27') // Thanksgiving between
    expect(arrival(false, new Date('2027-05-31T14:00:00Z')).leaves).toBe('tomorrow') // Memorial Day
    expect(arrival(false, new Date('2027-07-05T14:00:00Z')).leaves).toBe('tomorrow') // July 4 on a Sunday
  })
  it('gives freight longer, across a month end', () => expect(arrival(true, new Date('2027-03-24T14:00:00Z'))).toEqual({ leaves: 'today', arrives: 'Mar 31 to Apr 7' }))
})

describe('delivery lines', () => {
  const now = new Date('2027-03-02T14:00:00Z')
  it('has no dates until the page runs in a browser', () => {
    expect(deliveryLine(stock('in_stock'), 900, null)).toBe('Leaves within a business day, then takes 1 to 5 business days.')
    expect(deliveryLine(stock('in_stock'), HEAVY, now)).toBe('Leaves today, arrives Mar 9 to 16.')
  })
  it('promises no date for what is not here', () => {
    expect(deliveryLine(stock('more_on_way', 'Expected in 3–4 weeks'), 900, now)).toBe('Expected in 3–4 weeks, then 1 to 5 business days to you.')
    expect(deliveryLine(stock('built_to_order', 'About 6–8 weeks'), HEAVY, now)).toBe('About 6–8 weeks to build, then 5 to 10 business days to you.')
    expect(deliveryLine(stock('pre_order'), 900, now)).not.toMatch(/Mar/)
    expect(deliveryLine(stock('sold_out'), 900, now)).toBeNull()
  })
  it('speaks for a mixed cart', () => {
    const here = { stock: stock('in_stock'), grams: 900 }, later = { stock: stock('pre_order'), grams: 900 }
    expect(cartDeliveryLine([here], now)).toBe('Leaves today, arrives Mar 3 to 9.')
    expect(cartDeliveryLine([here, later], now)).toBe('What is in stock leaves today, arrives Mar 3 to 9. The rest follows at no extra cost.')
    expect(cartDeliveryLine([here, { stock: stock('in_stock'), grams: HEAVY }], now)).toBe('Leaves today, arrives Mar 3 to 9. Freight arrives Mar 9 to 16.')
    expect(cartDeliveryLine([later, later], now)).toBe('Each part leaves as soon as it reaches us.')
  })
})
