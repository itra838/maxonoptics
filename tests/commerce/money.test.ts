import { describe, expect, it } from 'vitest'
import { formatMoney, fromCents, multiplyMoney, sumMoney, toCents } from '@/lib/commerce/money'

const m = (amount: string) => ({ amount, currencyCode: 'USD' as const })

describe('money', () => {
  it('converts to and from cents', () => {
    expect(toCents(m('649.95'))).toBe(64995)
    expect(toCents(m('10'))).toBe(1000)
    expect(fromCents(1000)).toEqual(m('10.00'))
    expect(fromCents(5)).toEqual(m('0.05'))
  })
  it('sums money in cents', () => {
    expect(sumMoney([m('0.10'), m('0.20')]).amount).toBe('0.30')
    expect(sumMoney([]).amount).toBe('0.00')
    expect(multiplyMoney(m('649.95'), 3).amount).toBe('1949.85')
  })
  it('parses decimal strings without floats', () => {
    expect(toCents('1949.85')).toBe(194985)
    expect(toCents('5')).toBe(500)
    expect(toCents('5.5')).toBe(550)
    expect(() => toCents('1.005')).toThrow(RangeError)
    expect(() => toCents('abc')).toThrow(RangeError)
  })
  it('formats USD', () => {
    expect(formatMoney(m('1949.85'))).toBe('$1,949.85')
    expect(formatMoney(m('5'))).toBe('$5.00')
  })
})
