import type { Money } from './types'

export function toCents(m: Money): number {
  return Math.round(parseFloat(m.amount) * 100)
}

export function fromCents(c: number): Money {
  return { amount: (Math.round(c) / 100).toFixed(2), currencyCode: 'USD' }
}

export function sumMoney(ms: Money[]): Money {
  return fromCents(ms.reduce((t, m) => t + toCents(m), 0))
}

export function multiplyMoney(m: Money, qty: number): Money {
  return fromCents(toCents(m) * qty)
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export function formatMoney(m: Money): string {
  return usd.format(toCents(m) / 100)
}
