// Pictures of comets and asteroids, built once by scripts/astronomy/build-asteroid-photos.py and
// build-comet-photos.py. A comet changes from week to week, so its picture always carries its date.
import asteroids from '@/data/astronomy/asteroid-looks.json'
import comets from '@/data/astronomy/comet-photos.json'
import type { SmallBody } from './small-bodies'

export interface AsteroidLook {
  /** diameter, km */
  km: number
  /** a real image, or its shape as measured from Earth, drawn by us */
  pic?: 'photo' | 'model'
  src?: string
  /** what the square picture spans, km */
  wide: number
  credit: { text: string; href: string } | null
}

export interface CometPhoto {
  /** the comet alone, transparent around it, north up */
  src: string
  /** the same field as taken, stars included */
  sky: string
  /** day it was taken, YYYY-MM-DD */
  date: string
  /** width of the square, degrees */
  wide: number
  /** our distance to it then, AU */
  earth: number
  /** where the tail points in the picture, degrees from north through east; null without a clear tail */
  tailPa: number | null
}

export const ESO_CREDIT = { text: 'ESO/M. Kornmesser/Vernazza et al./MISTRAL algorithm (ONERA/CNRS)', href: 'https://www.eso.org/public/images/eso2114a/' }
export const ZTF_CREDIT = { text: 'Zwicky Transient Facility, via NASA/IPAC Infrared Science Archive', href: 'https://irsa.ipac.caltech.edu/Missions/ztf.html' }

export function asteroidLook(b: SmallBody): AsteroidLook | null {
  const number = b.name.split(' ')[0]
  const a = (asteroids as Record<string, { km: number; pic?: string; wide?: number; model?: number }>)[number]
  if (!a) return null
  const pic = a.pic as AsteroidLook['pic']
  return {
    km: a.km,
    pic,
    src: pic && `/sky/asteroids/${number}.webp`,
    wide: a.wide ?? a.km,
    credit: pic === 'photo' ? ESO_CREDIT : pic ? { text: 'DAMIT, Charles University, Prague', href: `https://damit.cuni.cz/projects/damit/asteroid_models/view/${a.model}` } : null,
  }
}

const file = (name: string) => name.replace(/ \(.*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')

export function cometPhoto(b: SmallBody): CometPhoto | null {
  const c = (comets as Record<string, Omit<CometPhoto, 'src' | 'sky'>>)[b.name]
  return c ? { ...c, src: `/sky/comets/${file(b.name)}.webp`, sky: `/sky/comets/${file(b.name)}-sky.webp` } : null
}

/** Apparent width in arcseconds of something `km` wide, `au` away. */
export const arcsec = (km: number, au: number) => (km / (au * 149597870.7)) * 206265

/** "3 October 2026" the American way: Oct 3, 2026. */
export const takenOn = (iso: string) => new Date(`${iso}T12:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
