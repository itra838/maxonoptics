// One clear line for tonight: go, maybe or no-go, from the hourly clouds, gusts and rain.
// The limits are rules of thumb, named here so the page can state them.
import type { HourCell } from '@/lib/sky-planner/sky-model'

/** At or above these an hour doesn't count as usable. */
export const LIMITS = { cloud: 60, gustKph: 40, rainPct: 30 } as const
/** From here gusts shake a telescope enough to blur long exposures, about 18 mph. */
export const GUST_CARE_KPH = 29
/** From this average on, clouds come and go too much for a plain yes. */
export const CLOUD_CARE = 40
/** Up to here the sky may be called nearly clear. */
const LITTLE_CLOUD = 20

export interface GoNoGo {
  verdict: 'go' | 'maybe' | 'no'
  headline: string
  detail: string
}

const HOUR = 3600000
const mph = (kph: number) => Math.round(kph / 1.609344)

export function usableHour(h: Pick<HourCell, 'cloud' | 'gust' | 'rain'>): boolean {
  return h.cloud != null && h.cloud < LIMITS.cloud && (h.gust ?? 0) < LIMITS.gustKph && (h.rain ?? 0) < LIMITS.rainPct
}

/** Names only what the forecast really had numbers for. */
function calm(cloud: number, night: readonly HourCell[]): string {
  const gusts = night.every((h) => h.gust != null)
  const rain = night.every((h) => h.rain != null)
  const sky = cloud <= LITTLE_CLOUD ? 'Little cloud' : `About ${cloud}% cloud`
  return gusts && rain ? `${sky}, no strong gusts and no rain in the forecast.` : gusts ? `${sky} and no strong gusts in the forecast.` : rain ? `${sky} and no rain in the forecast.` : `${sky} in the forecast.`
}

/** Null when the forecast doesn't cover the night, so the page never judges a night it can't see. */
export function goNoGo(hours: readonly HourCell[], dark: { start: Date; end: Date }, time: (d: Date) => string, telescope = true): GoNoGo | null {
  const night = hours.filter((h) => h.t.getTime() + HOUR > dark.start.getTime() && h.t.getTime() < dark.end.getTime())
  if (!night.length || night.some((h) => h.cloud == null)) return null

  // The longest gap in the dark, and the clearer one of two as long.
  const darkMs = (r: readonly HourCell[]) => (r.length ? Math.min(r[r.length - 1].t.getTime() + HOUR, dark.end.getTime()) - Math.max(r[0].t.getTime(), dark.start.getTime()) : 0)
  const clouds = (r: readonly HourCell[]) => r.reduce((a, h) => a + h.cloud!, 0) / r.length
  let best: HourCell[] = []
  let run: HourCell[] = []
  for (const h of night) {
    run = usableHour(h) ? [...run, h] : []
    const more = darkMs(run) - darkMs(best)
    if (more > 0 || (more === 0 && run.length && clouds(run) < clouds(best))) best = run
  }
  const wet = night.filter((h) => (h.rain ?? 0) >= LIMITS.rainPct)
  const wettest = Math.max(0, ...night.map((h) => h.rain ?? 0))
  if (!best.length) {
    const cloudy = night.filter((h) => h.cloud! >= LIMITS.cloud).length
    const windy = night.filter((h) => (h.gust ?? 0) >= LIMITS.gustKph).length
    const why =
      wet.length >= Math.max(cloudy, windy)
        ? `Rain is possible all through the dark hours (up to ${Math.round(wettest)}%).`
        : cloudy >= windy
          ? 'Clouds cover the sky through the dark hours.'
          : `Gusts reach ${mph(Math.max(...night.map((h) => h.gust ?? 0)))} mph${telescope ? ', too much for most telescopes' : ' all through the dark hours'}.`
    return { verdict: 'no', headline: 'No-go tonight', detail: why }
  }

  const from = new Date(Math.max(best[0].t.getTime(), dark.start.getTime()))
  const to = new Date(Math.min(best[best.length - 1].t.getTime() + HOUR, dark.end.getTime()))
  const length = (to.getTime() - from.getTime()) / HOUR
  const whole = best.length === night.length
  const span = whole ? 'all night' : `${time(from)} to ${time(to)}`
  const gust = Math.max(0, ...best.map((h) => h.gust ?? 0))
  const later = wet.find((h) => h.t >= to)
  const earlier = !later && wet.length > 0
  const notes: string[] = []
  if (gust >= GUST_CARE_KPH) notes.push(`Gusts reach ${mph(gust)} mph in that time: ${telescope ? 'keep the telescope low and out of the wind' : 'find a spot out of the wind'}.`)
  if (later) notes.push(`Rain is possible from ${time(later.t)} (${Math.round(Math.max(...wet.map((h) => h.rain ?? 0)))}%): pack up before then.`)
  else if (earlier) notes.push(`Rain is possible before that (${Math.round(wettest)}%), so set up late.`)
  const cloud = Math.round(clouds(best))
  if (cloud >= CLOUD_CARE) notes.push(`About ${cloud}% cloud in that time: expect gaps, not a clear sky.`)
  const good = (length >= 3 || length >= ((dark.end.getTime() - dark.start.getTime()) / HOUR) * 0.6) && gust < GUST_CARE_KPH && cloud < CLOUD_CARE
  if (!notes.length) notes.push(whole ? calm(cloud, night) : good ? 'The rest of the night looks worse.' : 'It is a short gap, so choose one target.')
  const missing = [night.some((h) => h.gust == null) && 'gusts', night.some((h) => h.rain == null) && 'rain'].filter(Boolean).join(' or ')
  if (missing) notes.push(`The forecast has no numbers for ${missing}.`)
  return { verdict: good ? 'go' : 'maybe', headline: `${good ? 'Go' : 'Maybe'}: ${span}`, detail: notes.join(' ') }
}
