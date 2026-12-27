// Sky Explorer: what would help with tonight's target, tonight's air and the reader's own setup.
import { planetaryFRatio } from '@/lib/astronomy/framing'
import type { OpticsReadout } from '@/lib/astronomy/optics'
import type { ScoredTarget } from '@/lib/astronomy/scoring'
import type { Hardware } from '@/lib/astronomy/types'
import { filterFor } from '@/lib/store/fit'
import { n, type FilterSize, type StoreItem } from '@/lib/store/item'
import { bestVariant, offers, pickOf, toPick, type Offer, type Suggestion } from './core'

export interface SkyInput {
  hardware: Hardware
  optics: OpticsReadout
  bortle: number
  moon: { illumination: number; up: boolean }
  /** Air temperature minus dew point, °C */
  dewSpread: number | null
  target: Pick<ScoredTarget, 'name' | 'type' | 'sizeArcmin'> | null
}

type Tube = 'refractor' | 'flat' | 'mirror' | 'sct' | 'smart' | 'lens' | 'unknown'
/** Preset ids start with the kind of telescope. A custom one says nothing about its design, so nothing is assumed. */
export function tubeOf(h: Hardware): Tube {
  const id = h.telescopeId ?? ''
  if (id.startsWith('smart')) return 'smart'
  if (id.startsWith('lens')) return 'lens'
  if (id.startsWith('sct')) return 'sct'
  if (id.startsWith('dob') || id.startsWith('newt')) return 'mirror'
  if (id === 'frac-61' || id.startsWith('flat')) return 'flat'
  return id.startsWith('frac') ? 'refractor' : 'unknown'
}
/** "the Orion Nebula", but "Bode’s Galaxy", "NGC 7000" and "Mars" */
const named = (t: { name: string }) => (/(nebula|galaxy|cluster|cloud|loop|remnant)$/i.test(t.name) && !/['’]s?\b/.test(t.name) && !/^(the|ngc|ic|m ?\d)/i.test(t.name) ? `the ${t.name}` : t.name)
const GLOWING = ['emission', 'snr', 'planetary']
const deg = (x: number) => (x >= 1 ? `${n(x)}°` : `${n(x * 60, 0)}′`)
const sensorMm = (h: Hardware) => Math.hypot(h.sensorWidthPx, h.sensorHeightPx) * h.pixelUm / 1000

/** The filter that suits this target, sky and camera, when one on sale does. */
export function filterHelp(i: SkyInput, items: StoreItem[]): Suggestion | null {
  const { target: t, hardware: h, bortle } = i
  const moonlit = i.moon.up && i.moon.illumination >= 0.5
  if (!t || !GLOWING.includes(t.type) || (bortle < 6 && !moonlit)) return null
  const glow = bortle >= 6 ? `Under a Bortle ${bortle} sky` : `With the Moon ${Math.round(i.moon.illumination * 100)}% lit`
  if (h.mode === 'visual') {
    const f = offers(items, (x, v) => x.tags.includes('uhc') && (v.title === '' || v.title.includes('1.25"')))[0]
    return f ? {
      id: 'sky-filter', kind: 'add', picks: [pickOf(f)], title: `Make ${named(t)} stand out`,
      why: `${glow} the background washes it out. A nebula filter on your eyepiece darkens the sky and lets the nebula’s own light through. It does nothing for galaxies or star clusters.`,
      free: 'Give your eyes 20 minutes in the dark, then look slightly to one side of it.',
    } : null
  }
  const tube = tubeOf(h)
  if (h.mode !== 'imaging' || tube === 'smart' || tube === 'lens') return null
  const mono = h.cameraId?.startsWith('mono') ?? false
  const line = t.type === 'planetary' ? /oiii/i : /h-?alpha/i
  const diag = sensorMm(h)
  const covers = (sizes: FilterSize[] | undefined, title: string) => {
    const size = sizes && filterFor(sizes, diag)
    return !!size && (title === '' || title.startsWith(size))
  }
  const f = offers(items, (x, v) => x.kind === 'filter' && (mono ? x.tags.includes('mono-imaging') && x.tags.includes('narrowband-filter') && line.test(x.title) : x.tags.includes('dual-band')) && covers(x.x.filterSizes, v.title))[0]
  if (!f) return null
  const size = filterFor(f.item.x.filterSizes!, diag)
  return {
    id: 'sky-filter', kind: 'add', picks: [pickOf(f)], title: `Cut the glow around ${named(t)}`,
    why: `${glow} most of what your camera records is skyglow. This passes ${mono ? `only the ${t.type === 'planetary' ? 'oxygen' : 'hydrogen'} light the nebula gives off` : 'the hydrogen and oxygen light the nebula gives off and blocks nearly all the rest'}. The ${size} size covers your ${n(diag, 0)} mm sensor.${mono || h.cameraId ? '' : ' It is made for color cameras.'}`,
    free: bortle >= 6 ? 'An hour under a darker sky beats any filter, if you can travel.' : 'Wait for the Moon to set, or pick one of the Moon-free nights among the next 30.',
  }
}

function reducer(i: SkyInput, items: StoreItem[]): Suggestion | null {
  const { target: t, optics: o, hardware: h } = i
  if (!t || o.kind !== 'imaging' || t.type === 'planet' || t.type === 'moon') return null
  const [big, small] = [t.sizeArcmin[0] / 60, t.sizeArcmin[1] / 60]
  const [long, short] = [Math.max(o.fovWidthDeg, o.fovHeightDeg), Math.min(o.fovWidthDeg, o.fovHeightDeg)]
  if (big <= long && small <= short) return null
  const tube = tubeOf(h)
  const tag = tube === 'refractor' ? 'refractor-accessory' : tube === 'sct' ? 'sct-accessory' : null
  if (!tag) return null
  const f = offers(items, (x) => {
    const m = x.x.magnification
    return x.kind === 'corrector' && x.tags.includes(tag) && !!m && m < 1 && big <= long / m && small <= short / m && (x.x.imageCircle ?? 0) >= sensorMm(h)
  })[0]
  if (!f) return null
  const m = f.item.x.magnification!
  return {
    id: 'sky-reducer', kind: 'add', picks: [pickOf(f)], title: `Fit all of ${named(t)} in one frame`,
    why: `It spans ${deg(big)} × ${deg(small)} and your frame covers ${deg(long)} × ${deg(short)}. A ${m}× reducer turns your ${h.focalLengthMm} mm into ${n(h.focalLengthMm * m, 0)} mm and widens the frame to ${deg(long / m)} × ${deg(short / m)}. Check that it threads onto your focuser.`,
    free: 'Shoot it as a mosaic. The Plan view lays out the panels.',
  }
}

function planet(i: SkyInput, items: StoreItem[]): Suggestion | null {
  const { target: t, optics: o, hardware: h } = i
  if (!t || (t.type !== 'planet' && t.type !== 'moon')) return null
  if (o.kind === 'imaging') {
    const tube = tubeOf(h)
    if (t.type === 'moon' || tube === 'smart' || tube === 'lens') return null
    const { target, barlow } = planetaryFRatio(h.pixelUm, o.focalRatio)
    if (barlow <= 1.4) return null
    const power = (title: string) => Number(/([\d.]+)\s*×/.exec(title)?.[1] ?? 0)
    // The smallest one that gets there. Going far past it only dims the picture.
    const f = offers(items, (x, v) => x.kind === 'barlow' && power(v.title) >= barlow * 0.85 && power(v.title) <= barlow * 1.6).sort((a, b) => power(a.variant.title) - power(b.variant.title))[0]
    if (!f) return null
    const p = power(f.variant.title)
    return {
      id: 'sky-barlow', kind: 'add', picks: [pickOf(f)], title: `More detail on ${t.name}`,
      why: `With ${n(h.pixelUm, 2)} µm pixels, planet detail shows best near f/${n(target, 0)}. You are at f/${n(o.focalRatio)}, and a ${p}× Barlow takes you to f/${n(o.focalRatio * p, 0)}.`,
      free: 'Shoot when it is highest, and stack the sharpest frames of a short video.',
    }
  }
  if (o.kind !== 'visual') return null
  if (t.type === 'moon') {
    if (i.moon.illumination < 0.6 || h.apertureMm < 150) return null
    const f = offers(items, (x) => x.tags.includes('moon-filter'))[0]
    return f ? {
      id: 'sky-moon-filter', kind: 'add', picks: [pickOf(f)], title: 'Take the glare off the Moon',
      why: `It is ${Math.round(i.moon.illumination * 100)}% lit, and ${n(h.apertureMm, 0)} mm of aperture makes that dazzling. It is safe to look at, but a neutral filter brings back the contrast.`,
      free: 'Use more magnification. It dims the view too.',
    } : null
  }
  // Steady air rarely supports more than 200×, and a telescope no more than about 1.5× its aperture in mm.
  const most = Math.min(200, h.apertureMm * 1.5)
  if (o.magnification >= most * 0.6) return null
  const e = eyepieces(items).filter((x) => h.focalLengthMm / x.mm <= most * 1.01 && h.focalLengthMm / x.mm >= most * 0.65)[0]
  if (!e) return null
  const mag = h.focalLengthMm / e.mm
  return {
    id: 'sky-eyepiece', kind: 'add', picks: [toPick(e.item, e.variant)], title: `A closer look at ${t.name}`,
    why: `Your eyepiece gives ${n(o.magnification, 0)}×, where it is still a small disk. ${n(e.mm)} mm gives ${n(mag, 0)}×, about as much as the air allows on most nights.`,
    free: 'If you have a Barlow, use it with the eyepiece you have.',
  }
}

/** Every 1.25" eyepiece on sale by focal length, best offer first */
function eyepieces(items: StoreItem[]) {
  return offers(items, (x, v) => x.kind === 'eyepiece' && !/2"/.test(v.title)).flatMap(({ item, variant }) => {
    const mm = Number(/([\d.]+)\s*mm/.exec(variant.title)?.[1] ?? (item.x.eyepieces?.length === 1 ? item.x.eyepieces[0] : NaN))
    // A barrel that lists only 2" may not fit; one that lists nothing is not a match either.
    return Number.isFinite(mm) && item.x.barrel?.includes('1.25"') ? [{ item, variant, mm, field: item.x.apparentField }] : []
  })
}

function wideEyepiece(i: SkyInput, items: StoreItem[]): Suggestion | null {
  const { target: t, optics: o, hardware: h } = i
  if (!t || o.kind !== 'visual' || t.type === 'planet' || t.type === 'moon') return null
  const size = t.sizeArcmin[0] / 60
  if (size <= o.trueFovDeg) return null
  const field = (e: { mm: number; field?: number }) => ((e.field ?? 0) * e.mm) / h.focalLengthMm
  const ratio = h.focalLengthMm / h.apertureMm
  const e = eyepieces(items).filter((x) => field(x) >= size * 1.05 && x.mm / ratio <= 7)[0]
  if (!e) return null
  return {
    id: 'sky-wide', kind: 'add', picks: [toPick(e.item, e.variant)], title: `See all of ${named(t)} at once`,
    why: `It spans ${deg(size)} and your eyepiece shows ${deg(o.trueFovDeg)}. ${n(e.mm)} mm shows ${deg(field(e))} in your telescope, so it fits with sky around it.`,
    free: 'Sweep across it slowly, or try binoculars.',
  }
}

/** "3–4 in Tube" or "8 in Tube" against an aperture. Tubes are a little wider than their optics. */
export function fitsTube(title: string, apertureMm: number): boolean {
  const m = /([\d.]+)(?:\s*[–-]\s*([\d.]+))?\s*in\b/.exec(title)
  const inches = apertureMm / 25.4
  return !!m && inches >= Number(m[1]) - 0.7 && inches <= Number(m[2] ?? m[1]) + 0.3
}

/** What keeps dew off this telescope: a strap or shield in its size, or advice when nothing on sale is known to fit. */
export function dewHelp(h: Hardware, items: StoreItem[]): { offer: Offer | null; shield: boolean; text: string } {
  const tube = tubeOf(h)
  const tip = (text: string) => ({ offer: null, shield: false, text })
  if (tube === 'mirror') return tip('Your tube shields the main mirror, so you need no heater there. Keep eyepieces capped or in a warm pocket.')
  if (tube === 'smart') return tip('Turn on the lens heater in the app if yours has one, and plan for the extra battery use.')
  if (tube === 'lens') return tip('Fit the lens hood, and tape a small hand warmer under the front of the lens.')
  const sized = (tag: string) => offers(items, (x, v) => x.tags.includes(tag) && fitsTube(v.title, h.apertureMm))[0]
  const shield = tube === 'sct' ? sized('dew-shield') : undefined
  return {
    offer: shield ?? sized('dew-heater') ?? null, shield: !!shield,
    text: tube === 'sct' ? 'Roll a foam camping mat into a tube around the front. It works the same way.' : 'Extend the built-in dew shield fully, and cap the telescope between targets.',
  }
}

function dew(i: SkyInput, items: StoreItem[]): Suggestion | null {
  if (i.dewSpread === null || i.dewSpread > 3 || i.hardware.mode === 'naked-eye') return null
  const air = i.dewSpread <= 0 ? 'The air is at its dew point' : `The air is ${n(i.dewSpread * 1.8)} °F above its dew point`
  const { offer, shield, text } = dewHelp(i.hardware, items)
  if (!offer) {
    const fog = ['mirror', 'smart', 'lens'].includes(tubeOf(i.hardware)) ? '' : 'Front glass will fog. '
    return { id: 'sky-dew', kind: 'tip', picks: [], title: 'Dew is likely tonight', why: `${air}. ${fog}${text}` }
  }
  return {
    id: 'sky-dew', kind: 'add', picks: [pickOf(offer)], title: 'Dew is likely tonight', free: text,
    why: `${air}, so front glass will fog. ${shield ? 'A shield slows that down for hours and needs no power.' : 'A heater strap keeps the glass just warm enough. It runs on 12 V.'}`,
  }
}

function firstScope(i: SkyInput, items: StoreItem[]): Suggestion | null {
  if (!i.hardware.consideringFirstScope) return null
  const eye = offers(items, (x) => x.x.design === 'dobsonian' && (x.o.aperture_mm ?? 0) >= 140 && x.o.aperture_mm! <= 210)[0]
  const smart = offers(items, (x) => x.kind === 'smart')[0]
  const bright = i.bortle >= 6
  const order = (bright ? [smart, eye] : [eye, smart]).filter((o) => o !== undefined)
  if (!order.length) return null
  return {
    id: 'sky-first', kind: 'add', title: 'Two good ways to start', picks: order.map((o) => toPick(o.item, bestVariant(o.item))),
    why: bright
      ? `Under a Bortle ${i.bortle} sky a smart telescope shows nebulae and galaxies on your phone that no eyepiece will. A Dobsonian is better if you want to look with your own eyes, and shines on the Moon and planets.`
      : `Your sky is dark enough (Bortle ${i.bortle}) for a Dobsonian to show many of tonight’s targets by eye. A smart telescope suits you better if you want pictures with almost no setup.`,
    free: 'Visit a local astronomy club night and look through both before you decide.',
  }
}

/** Advice that costs nothing and has no product behind it */
function tips(i: SkyInput): Suggestion[] {
  const { optics: o, target: t } = i
  const out: Suggestion[] = []
  const solar = t?.type === 'planet' || t?.type === 'moon'
  if (o.kind === 'imaging' && o.sampling !== 'well-sampled' && !solar) {
    const s = o.scaleArcsecPerPx
    const over = o.sampling === 'oversampled'
    // A little coarse is normal for wide-field rigs and needs no comment.
    if (over || s > o.idealScale[1] * 1.6) out.push({
      id: 'sky-sampling', kind: 'tip', picks: [], title: over ? 'Finer than tonight’s air allows' : 'Stars may look blocky',
      why: over
        ? `At ${n(s, 2)}″ per pixel you record more than the ${n(o.seeingFwhm)}″ seeing delivers. Bin 2×2 for ${n(s * 2, 2)}″ and a cleaner picture. You need no new gear for this.`
        : `At ${n(s, 2)}″ per pixel each star lands on very few pixels. Dither between exposures and use drizzle when you stack.`,
    })
  }
  if (i.moon.up && i.moon.illumination >= 0.5 && t && ['galaxy', 'reflection', 'star-cloud', 'dark-nebula'].includes(t.type) && i.hardware.mode !== 'naked-eye') {
    out.push({
      id: 'sky-moon', kind: 'tip', picks: [], title: `The Moon is ${Math.round(i.moon.illumination * 100)}% lit`,
      why: `No filter fixes moonlight on ${named(t)}. Star clusters and the Moon itself look better tonight.`,
    })
  }
  return out
}

/** At most three, and at most two that point to a product. The target comes first, then the air, then the rest. */
export function suggestSky(i: SkyInput, items: StoreItem[]): Suggestion[] {
  const about = [firstScope(i, items), filterHelp(i, items), planet(i, items), wideEyepiece(i, items), reducer(i, items)].filter((x) => x !== null)
  const air = dew(i, items)
  const all = [...about.slice(0, 1), ...(air ? [air] : []), ...tips(i), ...about.slice(1)]
  let shop = 0
  return all.filter((x) => x.picks.length === 0 || ++shop <= 2).slice(0, 3)
}
