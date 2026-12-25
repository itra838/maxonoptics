// Spacecraft photos of the Moon and planets, used wherever the Sky Explorer draws one: the sky view,
// the framing planner, the object card and the Moon phase. Each globe photo is a square in which the
// disk touches all four edges, north up, transparent outside, so drawing the square at the disk's
// apparent diameter gives the true size. Oblate planets are stored round and flattened when drawn.
// Jupiter is Cassini's global map and Saturn its colours by latitude, each wrapped on a globe; the
// rest are whole-disk photos. Built by scripts/astronomy/build-body-photos.py.
import type { SolarBodyName } from './types'

export interface BodyPhoto {
  src: string
  /** sharper copy of the same picture, for zooming in */
  hd: string
  /** polar radius ÷ equatorial radius (IAU WGCCRE 2015) */
  flat: number
  /** photo for the object card when the bare globe isn't the whole picture (Saturn's rings) */
  card?: string
  credit: string
  source: string
}

const p = (id: string, flat: number, credit: string, nasaId: string, card?: string): BodyPhoto => ({ src: `/sky/${id}.webp`, hd: `/sky/${id}-hd.webp`, flat, credit, source: `https://images.nasa.gov/details/${nasaId}`, card })

export const BODY_PHOTO: Record<SolarBodyName, BodyPhoto> = {
  Moon: p('moon', 1, 'NASA Goddard, Lunar Reconnaissance Orbiter', 'GSFC_20171208_Archive_e000868'),
  Mercury: p('mercury', 1, 'NASA/Johns Hopkins APL/Carnegie Institution, MESSENGER', 'PIA15160'),
  Venus: p('venus', 1, 'NASA/JPL-Caltech, Mariner 10', 'PIA23791'),
  Mars: p('mars', 0.994, 'NASA/JPL/USGS, Viking Orbiter', 'PIA00407'),
  Jupiter: p('jupiter', 0.935, 'NASA/JPL/Space Science Institute, Cassini', 'PIA07782'),
  Saturn: p('saturn', 0.902, 'NASA/JPL/Space Science Institute, Cassini', 'PIA11141', '/sky/saturn-card.webp'),
  Uranus: p('uranus', 0.977, 'NASA/JPL-Caltech, Voyager 2', 'PIA18182'),
  Neptune: p('neptune', 0.983, 'NASA/JPL, Voyager 2', 'PIA01492'),
}

/** Saturn's rings (Cassini, PIA11142) seen face-on, transparent, the outer edge of the A ring touching all four edges. */
export const RING_PHOTO = '/sky/saturn-rings.webp'
export const RING_PHOTO_HD = '/sky/saturn-rings-hd.webp'
