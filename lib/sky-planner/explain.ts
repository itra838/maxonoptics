// What the numbers in Sky Explorer mean, in plain words, with advice for the visitor's own gear.
// Kept in one place, so two screens never explain the same number differently.
import type { OpticsReadout } from '@/lib/astronomy/optics'
import { SEEING_LIMIT_MAG } from '@/lib/astronomy/session-plan'
import type { TargetType } from '@/lib/astronomy/types'

export type Explained = readonly [name: string, text: string]
type Imaging = Extract<OpticsReadout, { kind: 'imaging' }>

const n = (x: number, d = 1) => x.toFixed(d)

/** How fine the camera sees, against what the air lets through at the chosen time. */
export function pixelScaleText(o: Imaging, planet = false): string {
  const s = o.scaleArcsecPerPx
  if (planet) return `How much sky lands on one pixel. Short video catches the moments when the air holds still, so planets and the Moon reward finer pixels than its usual blur suggests. The tips below say which Barlow suits yours.`
  const base = `How much sky lands on one pixel. The air blurs stars to about ${n(o.seeingFwhm)}″ at the chosen time.`
  if (o.sampling === 'oversampled') return `${base} Your ${n(s, 2)}″ is finer than that blur needs (oversampled), so joining pixels 2 × 2, called binning, loses no real detail and gives a cleaner picture.`
  if (o.sampling === 'undersampled') return `${base} Your ${n(s, 2)}″ is coarser than that (undersampled), which is normal for wide views. If stars look blocky, move the aim a little between photos (dithering) and stack with drizzle.`
  return `${base} Your ${n(s, 2)}″ suits that well.`
}

/** Advice for a deep-sky object that covers little of the camera frame. Planets get a Barlow instead: they are bright. */
export function smallTargetTip(o: Imaging, type: TargetType | null): string {
  if (type === 'double-star') return 'It is small in this frame. The two stars are bright, so a Barlow or a longer telescope can split them wider.'
  const why = 'It is small in this frame. A Barlow, as used for planets, doesn’t help here: at 2× it spreads the faint light so thin that you need about four times the exposure.'
  return o.sampling === 'undersampled'
    ? `${why} A telescope with a longer focal length and a wider opening shows more detail. Cropping the finished photo is the free way to get closer.`
    : `${why} Your pixels already catch about all the detail the air lets through, so crop the finished photo. For a bigger picture of it, use a longer telescope with a wider opening.`
}

const SEEING = 'How steady the air is, from 1 (boiling) to 10 (still). It matters most for planets, the Moon and double stars.'
const TRANSPARENCY = 'How clear the air is, from 1 (milky) to 10 (crisp). It matters most for galaxies and nebulae.'

export const CONDITION_TERMS: Explained[] = [
  ['Astronomical dark', 'The hours when the Sun is at least 18° below the horizon, so none of its light is left in the sky. Faint targets need them; the Moon and planets don’t.'],
  ['Moon', 'How much of it is lit. Above half, its light hides faint galaxies and nebulae while it is up. Star clusters and planets are the better choice then.'],
  ['Seeing', SEEING],
  ['Transparency (Transp.)', TRANSPARENCY],
  ['Dew', `How far the air is above the temperature at which water settles on your glass. Under about 5 °F (3 °C) expect dew: use a dew shield or a heater strap. Between 5 and 9 °F (3 to 5 °C), keep one at hand.`],
]

export function targetTerms(o: OpticsReadout): Explained[] {
  const out: Explained[] = [
    ['Altitude and Az', 'Altitude is the height: 0° is the horizon, 90° straight up. Az is the compass direction: 0° north, 90° east, 180° south, 270° west. Above 30° you look through much less air.'],
    ['Score', 'How good a choice it is for the chosen time, out of 100: its height, the hours it is up, the Moon, your light pollution, clouds, your gear, and how bright it is.'],
    ['Magnitude', 'Brightness, where a lower number is brighter. By eye you see to about 6 from a dark place, and only to about 4 from a city.'],
    ['Size', '1° is 60′ (minutes) and 1′ is 60″ (seconds). The full Moon is about half a degree, or 30′, wide.'],
  ]
  if (o.kind === 'imaging')
    out.push(
      ['Image scale', pixelScaleText(o)],
      ['Field', `The piece of sky your camera sees. f/${n(o.focalRatio)} is the focal length divided by the opening: a lower number collects faint glow faster.`],
      ['Target fills', 'Between about 20% and 70% makes an easy picture to frame. Over 100% needs a mosaic or a shorter telescope.'],
    )
  if (o.kind === 'visual')
    out.push(
      ['Magnification', `The telescope’s focal length divided by the eyepiece’s. Start low to find a target, then go up. ${Math.round(o.maxUsefulMag)}× is the most your opening can show; the air rarely allows more than about ${SEEING_LIMIT_MAG}×.`],
      ['Exit pupil', 'The width of the beam that enters your eye. 2 to 5 mm suits galaxies and nebulae, about 1 mm the Moon and planets. Light beyond your own pupil, 5 to 7 mm in the dark, is lost.'],
      ['True field', 'The width of the circle of sky you see.'],
      ['Dawes limit', 'The closest pair of equal stars your opening can split, in steady air. Smaller is finer.'],
      ['Reach', 'The faintest star your telescope shows under a dark sky. Your own sky brings it down, and spread-out glow is harder to see than a star.'],
    )
  if (o.kind === 'naked-eye') out.push(['Reach', 'The faintest star you can see by eye from a dark place. City light takes away most of them.'])
  return out
}

/** The readouts beside the framing view. */
export function frameTerms({ optics, smart = false, scope, planet, deepSky, circular, surface }: { optics: OpticsReadout; /** a smart telescope, which takes no Barlow */ smart?: boolean; /** framed with the telescope itself */ scope: boolean; planet: boolean; /** a galaxy, nebula or cluster, rather than a star or a figure of stars */ deepSky: boolean; circular: boolean; surface: boolean }): Explained[] {
  const out: Explained[] = [['Field of view', 'How much sky fits. For comparison, the full Moon is about half a degree (30′) wide.']]
  if (scope && optics.kind === 'imaging') {
    out.push(
      ['Pixel scale', pixelScaleText(optics, planet)],
      ['Focal length and ratio', 'Longer shows a smaller piece of sky, larger. A lower f-number collects faint glow faster.'],
      ...((smart ? [] : planet
        ? [['Barlow lens and Record', 'The Moon and planets are bright, so there is light to spare for enlarging them with a Barlow. Recording only the middle of the sensor gives more frames a second, and you keep the sharpest.']]
        : deepSky ? [['Why no Barlow here', 'You get that choice for the Moon and planets, which are bright. Galaxies and nebulae are faint: a 2× Barlow needs about four times the exposure, and the air’s blur is usually the limit already. Recording a small part of the sensor serves fast video, while these need long exposures, and you can crop later.']] : []) satisfies Explained[]),
    )
  }
  if (scope && optics.kind === 'visual') out.push(['Magnification', 'The telescope’s focal length divided by the eyepiece’s. A shorter eyepiece shows the target larger and dimmer.'])
  if (surface) out.push(['Surface brightness', 'How bright each patch of it is, on average. A higher number is fainter: about 22 is common for galaxies, and above 23 is hard from anywhere but a dark place.'])
  if (!circular) out.push(['Rotation (position angle)', 'How far the camera is turned from north toward east. At 0° the top of the photo faces north. Turn it until the target and its surroundings sit well.'])
  return out
}

export const FILTER_TERMS: Explained[] = [
  ['No filter', 'All the light. The usual choice for galaxies and star clusters with a color camera.'],
  ['L, R, G, B', 'For mono cameras. L takes all visible light for detail; red, green and blue add the color.'],
  ['Hα, OIII, SII', 'Each passes one color of glowing gas: hydrogen, oxygen or sulfur. They show nebulae from a city or in moonlight, and block most of a galaxy or star cluster.'],
  ['Dual-band', 'Hα and OIII in one filter, for color cameras.'],
  ['Longest with round stars', 'The longest photo your mount can follow before stars turn into lines. Not sure? Start with 30 s without guiding, look at the stars, and go longer while they stay round.'],
]

export const CALIBRATION_TERMS: Explained[] = [
  ['Darks', 'Photos with the telescope covered, as long as your normal ones and at the same temperature and gain. Your stacking program uses them to remove hot pixels and glow from the camera.'],
  ['Flats', 'Photos of an evenly lit surface, such as the twilight sky, with the camera angle and focus left alone. They remove dust spots and dark corners.'],
  ['Pause per photo', 'The time to save each photo and settle the mount. 5 to 10 seconds is typical.'],
]
