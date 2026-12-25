// Plain-language judgements for one target: how hard it is to photograph, how rare it is to get a
// good view from this latitude, and whether (and why) it can be seen at the chosen moment — or when
// it can be. Pure and deterministic.
import type { NightWindow } from './ephemeris'
import { solarSunLimit } from './night-plan'
import { coreShots, glows, photoTime, PRACTICAL_HOURS, typicalCamera } from './exposure'
import { sharplessClass } from './openngc'
import { fieldOfView, type OpticsReadout } from './optics'
import { brightHeart, effectiveMag, eyeShows, reachMag } from './reach'
import type { ScoredTarget } from './scoring'
import { clamp } from './sky-variables'
import { formatTime, nightWord } from './time'
import type { Hardware, SkyVariables } from './types'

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

/** The visitor's camera setup and sky, to judge a photo by the hours it takes there. */
export interface PhotoSetup {
  hardware: Hardware
  optics: OpticsReadout
  /** sky overhead without the Moon, mag per square arcsecond */
  sqm: number
}

const hoursText = (h: number) => (h < 1 ? 'half an hour' : h === 1 ? 'an hour' : `${h} hours`)

/** The same hours as the Photos step gives, so card and plan agree. Null for targets made of single stars. */
function difficultyHere(t: Pick<ScoredTarget, 'type' | 'mag' | 'magKnown' | 'sizeArcmin' | 'sizeKnown' | 'id'>, s: PhotoSetup): Grade | null {
  const camera = typicalCamera(s.hardware)
  const work = (filter: string) =>
    photoTime({
      target: { id: t.id, type: t.type, mag: t.magKnown === false ? null : t.mag, size: t.sizeKnown === false ? null : t.sizeArcmin, sharpless: sharplessClass(t.id) },
      hardware: s.hardware, camera, modes: camera.modes, filter, nm: 7, sky: s.sqm, darkSky: s.sqm, longest: 300, goal: 'good',
    })
  const plain = work(camera.mono ? 'L' : 'None')
  if (plain.hours == null) return null
  const line = glows(t.type) ? work(camera.mono ? 'Hα' : 'Dual-band') : null
  const helps = !!line?.hours && !line.never && (plain.never || (plain.hours >= 3 && line.hours <= plain.hours / 2))
  const easiest = helps ? line!.hours! * 1.5 : plain.hours
  const lost = plain.never && !helps
  const level = lost ? 5 : easiest <= 1.5 ? 1 : easiest <= 4 ? 2 : easiest <= 12 ? 3 : 4
  const filter = camera.mono ? 'an Hα filter' : 'a dual-band filter'
  const note = lost
    ? `More than ${PRACTICAL_HOURS} hours with your camera under your sky. A darker site helps most.`
    : plain.never
      ? `About ${hoursText(line!.hours!)} with ${filter}. Without one your sky is too bright for it.`
      : `About ${hoursText(plain.hours)} of photos${camera.mono ? ' in L' : ''} for a good result with your camera and sky${camera.mono && !glows(t.type) ? ', then R, G and B for the color' : ''}${helps ? `, or ${hoursText(line!.hours!)} with ${filter}` : ''}.`
  return { level, label: ['Easy', 'Moderate', 'Challenging', 'Hard', 'Too faint here'][level - 1], note: note + (t.id === 'M31' ? ' That is for the bright inner part; the faint outer arms take more.' : '') + (coreShots(t.id, 30) ? ' Its heart is so bright that it needs a few short photos of its own.' : '') }
}

/** How it sits in the frame, when that decides what gear it takes. */
function sizeNote(t: Pick<ScoredTarget, 'sizeArcmin' | 'sizeKnown'>, s: PhotoSetup | undefined): string {
  if (t.sizeKnown === false) return ''
  const [maj, min] = t.sizeArcmin
  if (!s) return maj > 100 ? ' It is also large, so a short focal length or a mosaic is needed.' : maj < 3 ? ' It is small, so it needs a long focal length.' : ''
  const f = fieldOfView(s.optics)
  const [long, short] = [Math.max(f.w, f.h) * 60, Math.min(f.w, f.h) * 60]
  return maj > long || min > short ? ' It is bigger than your frame, so plan a mosaic or fill the frame with a part of it.' : maj < short * 0.04 ? ' It stays small in your frame.' : ''
}

export function imagingDifficulty(t: Pick<ScoredTarget, 'type' | 'mag' | 'magKnown' | 'sizeArcmin' | 'id'> & { sizeKnown?: boolean }, setup?: PhotoSetup): Grade {
  if (t.type === 'moon') return { level: 1, label: 'Easy', note: 'Bright and large: any camera, even a phone held to the eyepiece, captures it.' }
  if (t.type === 'planet') {
    if (t.id === 'uranus' || t.id === 'neptune') return { level: 4, label: 'Hard', note: 'A tiny disk a few arcseconds across: long focal length, a planetary camera and steady air.' }
    if (t.id === 'mercury') return { level: 4, label: 'Hard', note: 'Always low in twilight, through thick, turbulent air near the horizon.' }
    return { level: 3, label: 'Moderate', note: 'Small but bright: record video with a planetary camera and stack the sharpest frames.' }
  }
  if (t.type === 'double-star' && (t.magKnown === false || t.mag > 9)) return { level: 3, label: 'Challenging', note: 'A faint, close pair: long focal length, steady air and good tracking to split it.' }
  if (t.type === 'double-star') return { level: 1, label: 'Easy', note: 'Bright stars: short exposures on almost any setup split them.' }
  const here = setup?.optics.kind === 'imaging' ? difficultyHere(t, setup) : null
  if (here) return { ...here, note: here.note + sizeNote(t, setup) }
  // Single stars show long before a glow does, under any sky: the Photos step says the same.
  if (setup?.optics.kind === 'imaging' && t.magKnown !== false && (t.type === 'open-cluster' || t.type === 'globular' || t.type === 'star-cloud'))
    return { level: t.mag < 7 ? 1 : t.mag < 10 ? 2 : 3, label: ['Easy', 'Moderate', 'Challenging'][t.mag < 7 ? 0 : t.mag < 10 ? 1 : 2], note: `Stars come through quickly: an hour of photos already looks good${t.mag < 10 ? '' : ', but its stars are faint'}.${sizeNote(t, setup)}` }
  const area = Math.max(0.01, t.sizeArcmin[0] * t.sizeArcmin[1])
  const surface = t.mag + 2.5 * Math.log10(area) // ≈ mag per arcmin²
  let level = surface < 11 ? 1 : surface < 12.8 ? 2 : surface < 14.2 ? 3 : surface < 15.3 ? 4 : 5
  if (t.sizeArcmin[0] < 3) level += 1 // needs long focal length and good tracking
  if ((t.type === 'open-cluster' || t.type === 'globular') && t.mag < 7) level = Math.min(level, 2)
  if (brightHeart(t.id) != null) level = 1
  level = clamp(level, 1, 5)
  const labels = ['Easy', 'Moderate', 'Challenging', 'Hard', 'Expert']
  const notes = [
    'Bright with good contrast: a few short exposures already show it well.',
    'Comes out with an hour or so of stacked exposures from a reasonably dark sky.',
    'Faint and spread out: several hours of data, a dark site or a filter help a lot.',
    'Low surface brightness: many hours of exposure and dark skies (or narrowband) needed.',
    'Extremely faint: long integrations from a dark site and careful processing.',
  ]
  return { level, label: labels[level - 1], note: notes[level - 1] + sizeNote(t, setup) }
}

/** What to expect at the eyepiece, or without one, for people who look instead of photograph. */
export function eyeNote(t: Pick<ScoredTarget, 'type' | 'id' | 'sizeArcmin'> & { sizeKnown?: boolean }, optics: OpticsReadout): string {
  const scope = optics.kind !== 'naked-eye'
  if (t.type === 'moon') return 'Look along the line between light and dark: the long shadows there show the craters best.'
  if (t.type === 'planet') {
    if (t.id === 'uranus' || t.id === 'neptune') return scope ? 'A tiny blue-green disk at high magnification; at low magnification it looks like a star.' : 'You need binoculars or a telescope to pick it out from the stars.'
    return scope ? 'Small but bright: use high magnification and wait for moments of steady air.' : 'By eye it is a bright, steady point of light. A telescope shows its disk.'
  }
  const wide = scope && t.sizeKnown !== false && t.sizeArcmin[0] > Math.max(fieldOfView(optics).w, fieldOfView(optics).h) * 60 ? ' It is bigger than your field of view, so start with your lowest magnification and look at it part by part.' : ''
  if (t.type === 'double-star') return scope ? 'Raise the magnification until the two stars stand apart.' : 'A telescope shows more of its stars than your eye does.'
  if (t.type === 'open-cluster' || t.type === 'star-cloud') return (scope ? 'Low magnification keeps the whole group together.' : 'Look for a small group or a misty patch; binoculars show many more of its stars.') + wide
  if (t.type === 'globular') return scope ? 'A round, hazy ball; more magnification starts to split its edge into stars.' : 'By eye it is at most a fuzzy star; binoculars help a lot.'
  return 'Expect a soft gray glow, not the colors of photos. Look slightly beside it and more of it appears.' + wide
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
  /** the real time, to tell tonight from another night; only tests set it */
  now?: Date
  tz: string
  /** the forecast reaches the viewing time; false when the cloud value is only a stand-in */
  forecast?: boolean
  /** to judge how hard it is to photograph; only used with a camera */
  setup?: PhotoSetup
  /** sky overhead without the Moon, mag per square arcsecond */
  sqm?: number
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

export function visibilityNow(t: ScoredTarget, ctx: VisibilityContext): Visibility {
  const fmt = (d: Date) => formatTime(d, ctx.tz)
  const solar = t.type === 'planet' || t.type === 'moon'
  const later = t.upFrom && t.upFrom.getTime() > ctx.viewingTime.getTime() ? t.upFrom : null
  const night = nightWord(ctx.window.darkStart, ctx.tz, ctx.now) === 'tonight' ? 'Tonight' : 'That night'
  const now = night === 'Tonight' ? 'right now' : 'at the chosen time'
  const tonight = later ? `${night} from ${fmt(later)}${t.upUntil ? ` to ${fmt(t.upUntil)}` : ''}` : null
  const seasonal = t.ra != null && t.dec != null ? `Evenings around ${bestEveningMonth(t.ra)}` : null
  const maxPossible = t.dec != null ? 90 - Math.abs(ctx.latitude - t.dec) : 90

  if (t.altNow < 0) {
    if (maxPossible < 5) return { visible: false, headline: 'Never rises from your latitude', details: [`Declination ${Math.round(t.dec ?? 0)}° stays below your horizon`], when: 'Only from farther south (or north)' }
    const earlier = t.upFrom && t.upUntil && t.upUntil <= ctx.viewingTime ? (t.upFrom < t.upUntil ? `Earlier that night, from ${fmt(t.upFrom)} to ${fmt(t.upUntil)}` : `Earlier that night, around ${fmt(t.upFrom)}`) : null
    return { visible: false, headline: `Below the horizon ${now}`, details: [`${Math.round(-t.altNow)}° below the horizon`], when: tonight ?? earlier ?? (t.upFrom ? `${night} from ${fmt(t.upFrom)}` : seasonal ?? `Not during darkness ${night.toLowerCase()}`) }
  }
  if (ctx.sunAlt > (solarSunLimit(t.id) ?? -6)) {
    const start = t.upFrom && t.upFrom > ctx.window.darkStart ? t.upFrom : ctx.window.darkStart
    const when = solar ? tonight : ctx.viewingTime > ctx.window.darkStart && ctx.viewingTime < ctx.window.darkEnd ? `Not ${night.toLowerCase()}: the sky stays this bright all night` : t.upFrom && start > ctx.viewingTime ? `From ${fmt(start)}` : seasonal
    return { visible: false, headline: ctx.sunAlt > 0 ? 'The Sun is up' : 'Sky still too bright (twilight)', details: [`Sun ${Math.abs(Math.round(ctx.sunAlt))}° ${ctx.sunAlt > 0 ? 'above' : 'below'} the horizon`], when }
  }
  if (t.altNow < 10) {
    return { visible: false, headline: t.altNow < 1.5 ? 'Right on the horizon' : `Too low: only ${Math.round(t.altNow)}° above the horizon`, details: ['Thick, hazy air and trees near the horizon hide it'], when: tonight ?? (t.maxAlt > 15 ? `Best at ${fmt(t.bestTime)} (${Math.round(t.maxAlt)}° up)` : seasonal) }
  }
  if (t.hidden) return { visible: false, headline: `Behind your own horizon ${now}`, details: [`${Math.round(t.altNow)}° up, but lower than what stands in that direction`], when: tonight ?? (t.maxAlt > 15 ? `Clear of it at ${fmt(t.bestTime)}` : `Not above your horizon ${night.toLowerCase()}`) }
  const cloudLevel = ctx.variables.cloudinessLevel
  if (cloudLevel >= 8) {
    const clear = ctx.hours.find((h) => h.t.getTime() > ctx.viewingTime.getTime() && h.cloud != null && h.cloud < 50 && h.t.getTime() <= ctx.window.darkEnd.getTime())
    return { visible: false, headline: 'Clouds will hide it', details: [`Forecast cloud cover is too thick ${now}`], when: clear ? `Clearer around ${fmt(clear.t)}` : `Not ${night.toLowerCase()}: check another night` }
  }
  const reach = reachMag(ctx.optics, ctx.apertureMm, ctx.variables)
  const effMag = effectiveMag(t)
  const seen = ctx.imaging ? null : eyeShows(t, ctx.optics, ctx.apertureMm, ctx.variables, ctx.sqm ?? 21)
  if (seen?.why === 'skyglow') return { visible: false, headline: 'Lost in the glow of your sky', details: ['Too spread out: at the eyepiece the bright sky covers it'], when: 'From a darker site' }
  if (seen?.why === 'faint') {
    return {
      visible: false,
      headline: ctx.optics.kind === 'naked-eye' ? `Too faint to see by eye ${night.toLowerCase()}` : `Too faint for your telescope ${night.toLowerCase()}`,
      details: [`About mag ${effMag.toFixed(1)} effective vs. your reach of ${reach.toFixed(1)}`],
      when: ctx.optics.kind === 'naked-eye' ? 'Use binoculars or a telescope, or go to a darker site' : 'A darker site, moonless night or larger aperture',
    }
  }

  const details: string[] = [`${Math.round(t.altNow)}° above the horizon`]
  details.push(ctx.sunAlt <= -18 ? 'fully dark sky' : `Sun ${Math.round(-ctx.sunAlt)}° below the horizon`)
  if (!solar) details.push(ctx.moon.alt <= 0 ? 'Moon below the horizon' : `${Math.round(t.moonSepDeg)}° from the ${Math.round(ctx.moon.illumination * 100)}% Moon`)
  if (ctx.forecast === false) details.push('no cloud forecast yet')
  else if (cloudLevel <= 3) details.push('clear forecast')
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
