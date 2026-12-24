// Turns the figures into plain sentences.
import { CLOUDY_CALL, CLOUD_SEEN, MIN_NIGHTS, SOURCES, cloudMiss, type Bias, type Session, type SourceId } from './engine'

export const sourceName = (id: SourceId) => SOURCES.find((x) => x.id === id)!.name
export const nightsText = (n: number) => `${n} ${n === 1 ? 'night' : 'nights'}`
const pts = (x: number) => `${Math.round(Math.abs(x))} ${Math.round(Math.abs(x)) === 1 ? 'point' : 'points'}`
export const hoursOf = (x: number) => String(Math.round(x * 10) / 10)
export const mph = (kph: number) => Math.round(kph / 1.609344)
/** A gap between temperatures, so no 32 is added */
export const gapText = (c: number) => `${Math.round(c * 1.8)} °F (${Math.round(c)} °C)`
export const DEW_GAP = 3

export function nightHeadline(s: Pick<Session, 'forecast' | 'seen'>): string {
  const miss = cloudMiss(s.forecast.cloud, s.seen.cloud)
  const seen = CLOUD_SEEN[s.seen.cloud].label.toLowerCase()
  if (miss === 0) return `It said ${s.forecast.cloud}% cloud and you had ${seen}. Spot on.`
  return `It said ${s.forecast.cloud}% cloud and you had ${seen}. ${miss < 0 ? 'Too gloomy' : 'Too hopeful'} by at least ${pts(miss)}.`
}

export const VERDICT: Record<Bias['verdict'], string> = { early: 'Too early', gloomy: 'Too gloomy', rosy: 'Too hopeful', fair: 'Fair', mixed: 'Hit and miss' }
export function verdictText(b: Bias, who: string): string {
  switch (b.verdict) {
    case 'early': return b.n === 0 ? `Score ${MIN_NIGHTS} nights to see which way the forecast leans.` : `${nightsText(b.n)} scored. ${MIN_NIGHTS - b.n} more before a pattern means anything.`
    case 'gloomy': return `Here ${who} promises more cloud than you get, by at least ${pts(b.mean)} on average.`
    case 'rosy': return `Here ${who} promises less cloud than you get, by at least ${pts(b.mean)} on average.`
    case 'fair': return `Here ${who} is close to what you see, off by about ${pts(b.size)} on average and leaning neither way.`
    case 'mixed': return `Here ${who} is off by about ${pts(b.size)} on average, but not reliably in one direction. There is no simple correction yet.`
  }
}

/** The bias in one practical line, or nothing when there is nothing to change */
export function planningText(b: Bias): string | null {
  if (b.verdict === 'gloomy') return 'Do not cancel on a middling forecast. Look outside before you give up.'
  if (b.verdict === 'rosy') return 'Keep a short plan ready, and look at a satellite picture before a long drive.'
  return null
}

/** People score the nights they went out, which hides forecasts that wrongly kept them in. */
export const needsCloudyNights = (sessions: Session[]) => sessions.length >= MIN_NIGHTS && !sessions.some((s) => s.forecast.cloud >= CLOUDY_CALL)

export interface NextTime { text: string; href?: string; link?: string }
export function nextTime(s: Pick<Session, 'forecast' | 'seen' | 'lost' | 'usedHours'>): NextTime[] {
  const out: NextTime[] = []
  const { dewGap, windKph } = s.forecast
  const warned = dewGap !== undefined && dewGap <= DEW_GAP
  if (s.lost.includes('dew')) out.push({
    text: dewGap === undefined ? 'Look at the dew point before you set up. When the air is within about 5 °F (3 °C) of it, glass fogs.'
      : warned ? `The forecast did warn you: the air came within ${gapText(dewGap)} of its dew point.` : `The forecast gave no warning, with ${gapText(dewGap)} between air and dew point. Glass cools below the air, so it can still fog.`,
    href: '/articles/dew-heater-banding', link: 'How much dew heat is enough',
  })
  if (s.lost.includes('wind')) out.push({ text: `${windKph !== undefined ? `Up to ${mph(windKph)} mph was forecast. Note what your mount can take, and use it as your limit.` : 'Note the wind speed your mount can take, and use it as your limit.'}` })
  if (s.lost.includes('seeing')) out.push({ text: 'A cloud forecast says nothing about steady air. Check the seeing row in Sky Explorer too.', href: '/articles/twinkling-vs-seeing', link: 'Twinkling and seeing are different' })
  if (s.lost.includes('power')) out.push({ text: 'Check the battery against the cold before the next night.', href: '/tools/power-check', link: 'Open the 12V tool' })
  if (s.lost.includes('cloud') && s.forecast.cloud <= 30) out.push({ text: 'A clear forecast that clouds over happens. Start with the target that matters most.' })
  if (s.usedHours === null && s.seen.cloud <= 1 && s.forecast.cloud >= 50) out.push({ text: 'You stayed in and it cleared. That is worth knowing, and it counts in your record.' })
  return out.slice(0, 3)
}
