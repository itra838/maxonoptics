// Arrival dates from the shipping policy: in-stock orders before 1 pm Eastern on a business day leave that day,
// ground takes 1 to 5 business days and freight 5 to 10. Weekends and the carriers' holidays don't count.
import type { Stock } from './item'
import { OVERSIZE_LB, pounds } from './shipping'

export const CUTOFF_HOUR = 13
export const GROUND_DAYS = [1, 5] as const
export const FREIGHT_DAYS = [5, 10] as const

const DAY = 86_400_000
/** A calendar day, held as midnight UTC so that adding days never meets a clock change. */
type Day = number
const at = (y: number, month: number, d: number): Day => Date.UTC(y, month - 1, d)
const weekday = (d: Day) => new Date(d).getUTCDay()

/** The nth weekday of a month, or the last one for n = -1. */
function nth(y: number, month: number, day: number, n: number): Day {
  if (n < 0) { const end = at(y, month + 1, 0); return end - ((weekday(end) - day + 7) % 7) * DAY }
  const first = at(y, month, 1)
  return first + (((day - weekday(first) + 7) % 7) + (n - 1) * 7) * DAY
}
/** A holiday on a weekend is kept on the nearest weekday. */
const observed = (d: Day) => (weekday(d) === 6 ? d - DAY : weekday(d) === 0 ? d + DAY : d)
/** Days the big US ground carriers neither collect nor deliver. */
const holidays = (y: number): Day[] => [observed(at(y, 1, 1)), observed(at(y + 1, 1, 1)), nth(y, 5, 1, -1), observed(at(y, 7, 4)), nth(y, 9, 1, 1), nth(y, 11, 4, 4), observed(at(y, 12, 25))]

const isBusiness = (d: Day) => weekday(d) % 6 !== 0 && !holidays(new Date(d).getUTCFullYear()).includes(d)
function addBusiness(d: Day, days: number): Day {
  let out = d
  for (let left = days; left > 0;) { out += DAY; if (isBusiness(out)) left-- }
  return out
}

const EASTERN = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23' })
function eastern(now: Date): { day: Day; hour: number } {
  const p = Object.fromEntries(EASTERN.formatToParts(now).map((x) => [x.type, Number(x.value)]))
  return { day: at(p.year, p.month, p.day), hour: p.hour }
}

const SHORT = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
const LONG = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' })
const span = (a: Day, b: Day) => `${SHORT.format(a)} to ${new Date(a).getUTCMonth() === new Date(b).getUTCMonth() ? new Date(b).getUTCDate() : SHORT.format(b)}`

export interface Arrival { /** "today", "tomorrow" or "Monday, Dec 28" */ leaves: string; /** "Jan 2 to 5" */ arrives: string }

/** When something in stock leaves and arrives, if it is ordered now. */
export function arrival(freight: boolean, now: Date): Arrival {
  const { day, hour } = eastern(now)
  const out = isBusiness(day) && hour < CUTOFF_HOUR ? day : addBusiness(day, 1)
  const [min, max] = freight ? FREIGHT_DAYS : GROUND_DAYS
  return { leaves: out === day ? 'today' : out === day + DAY ? 'tomorrow' : LONG.format(out), arrives: span(addBusiness(out, min), addBusiness(out, max)) }
}

export const isFreight = (grams: number | null) => pounds(grams) > OVERSIZE_LB

/** One sentence for a product. `now` is null until the page runs in a browser, because a prebuilt page has no today. */
export function deliveryLine(stock: Stock, grams: number | null, now: Date | null): string | null {
  const freight = isFreight(grams)
  const [min, max] = freight ? FREIGHT_DAYS : GROUND_DAYS
  const trip = `${min} to ${max} business days`
  switch (stock.mode) {
    case 'in_stock': {
      if (!now) return `Leaves within a business day, then takes ${trip}.`
      const a = arrival(freight, now)
      return `Leaves ${a.leaves}, arrives ${a.arrives}.`
    }
    case 'more_on_way': return `${stock.detail ? `${stock.detail}, then` : 'Once it reaches us,'} ${trip} to you.`
    case 'built_to_order': return `${stock.detail ? `${stock.detail} to build, then` : 'Once it is built,'} ${trip} to you.`
    case 'pre_order': return `Leaves on release day, then takes ${trip}. We charge your card when it leaves.`
    default: return null
  }
}

/** One sentence for a whole cart. Parts we are waiting for follow later, at no extra cost. */
export function cartDeliveryLine(parts: { stock: Stock; grams: number | null }[], now: Date | null): string | null {
  const here = parts.filter((p) => p.stock.mode === 'in_stock')
  if (!now || !parts.length) return null
  if (!here.length) return parts.length === 1 ? deliveryLine(parts[0].stock, parts[0].grams, now) : 'Each part leaves as soon as it reaches us.'
  const freight = here.some((p) => isFreight(p.grams))
  const ground = here.some((p) => !isFreight(p.grams))
  const a = arrival(!ground, now)
  const all = here.length === parts.length
  return `${all ? 'Leaves' : 'What is in stock leaves'} ${a.leaves}, arrives ${a.arrives}.${freight && ground ? ` Freight arrives ${arrival(true, now).arrives}.` : ''}${all ? '' : ' The rest follows at no extra cost.'}`
}
