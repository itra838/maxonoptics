// Plain-language judgements for one target: how hard it is to photograph, how rare it is to get a
// good view from this latitude, and whether (and why) it can be seen at the chosen moment — or when
// it can be. Pure and deterministic.
import type { NightWindow } from './ephemeris'
import { telescopeLimitingMag, type OpticsReadout } from './optics'
import type { ScoredTarget } from './scoring'
import { clamp, limitingMagnitude } from './sky-variables'
import { formatTime } from './time'
import type { SkyVariables } from './types'

export interface Grade {
  /** 1 (easiest / most common) … 5 */
  level: number
  label: string
  note: string
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Month when an object at this RA is due south around 9 pm local time (best evening viewing). */
export function bestEveningMonth(raHours: number): string {
  // Transit at local solar time t happens when RA_sun = RA − (t − 12h); for t = 21h, RA_sun = RA − 9h.
  // The Sun's RA is ≈ 0h at the March equinox (day ≈ 80) and advances ~2h per month.
  const sunRa = (((raHours - 9) % 24) + 24) % 24
  const day = (80 + (sunRa / 24) * 365.25) % 365.25
  return MONTHS[Math.min(11, Math.floor(day / 30.44))]
}

export function imagingDifficulty(t: Pick<ScoredTarget, 'type' | 'mag' | 'magKnown' | 'sizeArcmin' | 'id'>): Grade {
  if (t.type === 'moon') return { level: 1, label: 'Easy', note: 'Bright and large: any camera, even a phone held to the eyepiece, captures it.' }
  if (t.type === 'planet') {
    if (t.id === 'uranus' || t.id === 'neptune') return { level: 4, label: 'Hard', note: 'A tiny disk a few arcseconds across: long focal length, a planetary camera and steady air.' }
    if (t.id === 'mercury') return { level: 4, label: 'Hard', note: 'Always low in twilight, through thick, turbulent air near the horizon.' }
    return { level: 3, label: 'Moderate', note: 'Small but bright: record video with a planetary camera and stack the sharpest frames.' }
  }
  if (t.type === 'double-star' && (t.magKnown === false || t.mag > 9)) return { level: 3, label: 'Challenging', note: 'A faint, close pair: long focal length, steady air and good tracking to split it.' }
  if (t.type === 'double-star') return { level: 1, label: 'Easy', note: 'Bright stars: short exposures on almost any setup split them.' }
  const area = Math.max(0.01, t.sizeArcmin[0] * t.sizeArcmin[1])
  const surface = t.mag + 2.5 * Math.log10(area) // ≈ mag per arcmin²
  let level = surface < 11 ? 1 : surface < 12.8 ? 2 : surface < 14.2 ? 3 : surface < 15.3 ? 4 : 5
  if (t.sizeArcmin[0] < 3) level += 1 // needs long focal length and good tracking
  if ((t.type === 'open-cluster' || t.type === 'globular') && t.mag < 7) level = Math.min(level, 2)
  level = clamp(level, 1, 5)
  const labels = ['Easy', 'Moderate', 'Challenging', 'Hard', 'Expert']
  const notes = [
    'Bright with good contrast: a few short exposures already show it well.',
    'Comes out with an hour or so of stacked exposures from a reasonably dark sky.',
    'Faint and spread out: several hours of data, a dark site or a filter help a lot.',
    'Low surface brightness: many hours of exposure and dark skies (or narrowband) needed.',
    'Extremely faint: long integrations from a dark site and careful processing.',
  ]
  const wide = t.sizeArcmin[0] > 100 ? ' It is also large, so a short focal length or a mosaic is needed.' : t.sizeArcmin[0] < 3 ? ' It is small, so it needs a long focal length.' : ''
  return { level, label: labels[level - 1], note: notes[level - 1] + wide }
}

export function rarity(t: Pick<ScoredTarget, 'type' | 'id' | 'mag' | 'ra' | 'dec'>, latitude: number): Grade {
  if (t.type === 'moon') return { level: 1, label: 'Common', note: 'Up for part of almost every night of the month.' }
  if (t.type === 'planet') {
    if (t.id === 'mercury') return { level: 4, label: 'Rare', note: 'Only a few weeks a year, low in the twilight just after sunset or before sunrise.' }
    if (t.id === 'uranus' || t.id === 'neptune') return { level: 3, label: 'Uncommon', note: 'Up for months each year but needs binoculars or a telescope to spot.' }
    return { level: 2, label: 'Seasonal', note: 'Well placed for several months around opposition each year.' }
  }
  if (t.dec == null || t.ra == null) return { level: 2, label: 'Seasonal', note: '' }
  const maxAlt = 90 - Math.abs(latitude - t.dec)
  const month = bestEveningMonth(t.ra)
  if (maxAlt < 10) return { level: 5, label: 'Rare from here', note: `Never climbs above ${Math.max(0, Math.round(maxAlt))}° at your latitude: a trip south (or north) is the way to see it well.` }
  if (maxAlt < 25) return { level: 4, label: 'Low from here', note: `Peaks only ${Math.round(maxAlt)}° up from your latitude; best on clear evenings around ${month}.` }
  const circumpolar = latitude >= 0 ? t.dec >= 90 - latitude : t.dec <= -90 - latitude
  if (circumpolar) return { level: 1, label: 'Year-round', note: 'Circumpolar from your location: it never sets, so some part of every clear night works.' }
  return { level: 2, label: 'Seasonal', note: `Best in the evening sky around ${month}; hidden near the Sun for a few months each year.` }
}

export interface VisibilityContext {
  sunAlt: number
  window: NightWindow
  variables: SkyVariables
  optics: OpticsReadout
  imaging: boolean
  apertureMm: number
  latitude: number
  moon: { alt: number; illumination: number }
  hours: { t: Date; cloud: number | null }[]
  viewingTime: Date
  tz: string
}

export interface Visibility {
  visible: boolean
  /** One-line headline: why it can be seen now, or why not */
  headline: string
  /** Supporting facts (short phrases) */
  details: string[]
  /** When it can be seen, if not now */
  when: string | null
}

/** How faint an object this setup can show tonight (sky-brightness aware). */
function reachTonight(ctx: VisibilityContext): number {
  const eye = limitingMagnitude(ctx.variables)
  if (ctx.optics.kind === 'naked-eye') return eye
  // A telescope gains its aperture advantage over the eye, minus what the bright sky steals (~same mags).
  return telescopeLimitingMag(ctx.apertureMm) - (7.4 - eye) * 0.85
}

export function visibilityNow(t: ScoredTarget, ctx: VisibilityContext): Visibility {
  const fmt = (d: Date) => formatTime(d, ctx.tz)
  const solar = t.type === 'planet' || t.type === 'moon'
  const later = t.upFrom && t.upFrom.getTime() > ctx.viewingTime.getTime() ? t.upFrom : null
  const tonight = later ? `Tonight from ${fmt(later)}${t.upUntil ? ` to ${fmt(t.upUntil)}` : ''}` : null
  const seasonal = t.ra != null && t.dec != null ? `Evenings around ${bestEveningMonth(t.ra)}` : null
  const maxPossible = t.dec != null ? 90 - Math.abs(ctx.latitude - t.dec) : 90

  if (t.altNow < 0) {
    if (maxPossible < 5) return { visible: false, headline: 'Never rises from your latitude', details: [`Declination ${Math.round(t.dec ?? 0)}° stays below your horizon`], when: 'Only from farther south (or north)' }
    return { visible: false, headline: 'Below the horizon right now', details: [`${Math.round(-t.altNow)}° below the horizon`], when: tonight ?? (t.upFrom ? `Tonight from ${fmt(t.upFrom)}` : seasonal ?? 'Not during darkness tonight') }
  }
  if (ctx.sunAlt > -6) {
    return { visible: false, headline: ctx.sunAlt > 0 ? 'The Sun is up' : 'Sky still too bright (twilight)', details: [`Sun ${Math.round(ctx.sunAlt)}° ${ctx.sunAlt > 0 ? 'above' : 'below'} the horizon`], when: t.upFrom ? `From ${fmt(t.upFrom > ctx.window.darkStart ? t.upFrom : ctx.window.darkStart)}` : seasonal }
  }
  if (t.altNow < 10) {
    return { visible: false, headline: t.altNow < 1.5 ? 'Just rising above the horizon' : `Too low: only ${Math.round(t.altNow)}° above the horizon`, details: ['Thick, hazy air and trees near the horizon hide it'], when: tonight ?? (t.maxAlt > 15 ? `Best at ${fmt(t.bestTime)} (${Math.round(t.maxAlt)}° up)` : seasonal) }
  }
  if (t.hidden) return { visible: false, headline: 'Behind your own horizon right now', details: [`${Math.round(t.altNow)}° up, but lower than what stands in that direction`], when: tonight ?? (t.maxAlt > 15 ? `Clear of it at ${fmt(t.bestTime)}` : 'Not above your horizon tonight') }
  const cloudLevel = ctx.variables.cloudinessLevel
  if (cloudLevel >= 8) {
    const clear = ctx.hours.find((h) => h.t.getTime() > ctx.viewingTime.getTime() && h.cloud != null && h.cloud < 50 && h.t.getTime() <= ctx.window.darkEnd.getTime())
    return { visible: false, headline: 'Clouds will hide it', details: ['Forecast cloud cover is too thick right now'], when: clear ? `Clearer around ${fmt(clear.t)}` : 'Not tonight: check another night' }
  }
  const reach = reachTonight(ctx)
  const area = Math.max(0.01, t.sizeArcmin[0] * t.sizeArcmin[1])
  // Extended objects need more than their total magnitude suggests (light is spread out).
  const effMag = solar ? t.mag : t.mag + Math.max(0, Math.log10(area) - 0.5) * 0.9
  if (!ctx.imaging && effMag > reach + 0.3) {
    return {
      visible: false,
      headline: ctx.optics.kind === 'naked-eye' ? 'Too faint to see by eye tonight' : 'Too faint for your telescope tonight',
      details: [`About mag ${effMag.toFixed(1)} effective vs. your reach of ${reach.toFixed(1)}`],
      when: ctx.optics.kind === 'naked-eye' ? 'Use binoculars or a telescope, or go to a darker site' : 'A darker site, moonless night or larger aperture',
    }
  }

  const details: string[] = [`${Math.round(t.altNow)}° above the horizon`]
  details.push(ctx.sunAlt <= -18 ? 'fully dark sky' : `Sun ${Math.round(-ctx.sunAlt)}° below the horizon`)
  if (!solar) details.push(ctx.moon.alt <= 0 ? 'Moon below the horizon' : `${Math.round(t.moonSepDeg)}° from the ${Math.round(ctx.moon.illumination * 100)}% Moon`)
  if (cloudLevel <= 3) details.push('clear forecast')
  else details.push('some cloud about')
  const how = ctx.imaging
    ? 'your camera can capture it'
    : ctx.optics.kind === 'naked-eye'
      ? solar || effMag < reach - 1.5
        ? 'bright enough for the naked eye'
        : 'just within naked-eye reach'
      : `bright enough for your scope (reach mag ${reach.toFixed(1)})`
  const headline = `${t.altNow >= 45 ? 'High' : 'Up'} in a ${ctx.sunAlt <= -18 ? 'dark' : 'darkening'} sky and ${how}`
  return { visible: true, headline: headline.charAt(0).toUpperCase() + headline.slice(1), details, when: null }
}
