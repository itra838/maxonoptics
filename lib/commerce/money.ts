import type { Money } from './types'

const DECIMAL = /^-?\d+(\.\d{1,2})?$/

/** Parses a decimal string (or Money) to integer cents without floats. Throws RangeError on invalid input. */
export function toCents(m: Money | string): number {
  const amount = typeof m === 'string' ? m : m.amount
  if (!DECIMAL.test(amount)) throw new RangeError(`Invalid money amount: ${amount}`)
  const neg = amount.startsWith('-')
  const [whole, frac = ''] = (neg ? amount.slice(1) : amount).split('.')
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'))
  return neg ? -cents : cents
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
