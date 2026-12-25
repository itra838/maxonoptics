// Framing maths for the target planner: what the Moon and planets look like at a given moment
// (true apparent size, phase, Saturn's ring tilt, Jupiter's moons), the frames a user can choose
// (their telescope, camera lenses on their own sensor, binoculars), and mosaic panel layouts.
// Pure functions; positions come from astronomy-engine (VSOP87 / ELP), sizes from IAU radii.
import { Body, Equator, Illumination, JupiterMoons, RotationAxis, type Observer } from 'astronomy-engine'
import { fieldOfView, type OpticsReadout } from './optics'
import { frameCorners, offsetToRaDec } from './visibility'
import type { Hardware, SolarBodyName } from './types'

const D = Math.PI / 180
const AU_KM = 149597870.7

/** Equatorial radii, km (IAU WGCCRE 2015; Moon mean radius). */
export const BODY_RADIUS_KM: Record<SolarBodyName, number> = {
  Moon: 1737.4,
  Mercury: 2440.5,
  Venus: 6051.8,
  Mars: 3396.2,
  Jupiter: 71492,
  Saturn: 60268,
  Uranus: 25559,
  Neptune: 24764,
}
/** Saturn's A ring outer edge, in Saturn equatorial radii (136,775 km / 60,268 km). */
export const SATURN_RING_RATIO = 2.27

export interface MoonOffset {
  name: string
  /** offset from the planet's centre, arcsec, + east and + north */
  dx: number
  dy: number
  /** true when it is behind the planet's disk (hidden) */
  hidden: boolean
  /** true when it is in front of the disk (a transit) */
  transit: boolean
}

export interface SolarView {
  body: SolarBodyName
  /** J2000 topocentric position: RA hours, Dec degrees */
  ra: number
  dec: number
  distKm: number
  /** apparent equatorial diameter, arcsec */
  diameterArcsec: number
  /** lit fraction of the disk, 0–1 */
  phaseFraction: number
  /** position angle of the bright limb's midpoint, degrees from north through east */
  brightLimbPa: number
  /** position angle of the body's own north pole, degrees from north through east (−180–180) */
  northPa: number
  mag: number
  /** Saturn only: tilt of the rings towards us, degrees */
  ringTilt: number | null
  moons: MoonOffset[]
}

/**
 * Where a Solar System body is at `date` for this observer and how it looks.
 * Bright-limb angle: Meeus, Astronomical Algorithms (2nd ed.), eq. 48.5.
 */
export function solarView(body: SolarBodyName, date: Date, obs: Observer): SolarView {
  const b = Body[body]
  const eq = Equator(b, date, obs, false, true)
  const sun = Equator(Body.Sun, date, obs, false, true)
  const ill = Illumination(b, date)
  const distKm = eq.dist * AU_KM
  const diameterArcsec = (2 * Math.atan(BODY_RADIUS_KM[body] / distKm)) / D * 3600
  const a = eq.ra * 15 * D
  const d = eq.dec * D
  const a0 = sun.ra * 15 * D
  const d0 = sun.dec * D
  const chi = Math.atan2(Math.cos(d0) * Math.sin(a0 - a), Math.sin(d0) * Math.cos(d) - Math.cos(d0) * Math.sin(d) * Math.cos(a0 - a)) / D
  const axis = RotationAxis(b, date).north
  const northPa = Math.atan2(-Math.sin(a) * axis.x + Math.cos(a) * axis.y, -Math.sin(d) * Math.cos(a) * axis.x - Math.sin(d) * Math.sin(a) * axis.y + Math.cos(d) * axis.z) / D
  const moons: MoonOffset[] = []
  if (body === 'Jupiter') {
    const jm = JupiterMoons(date)
    const e = [-Math.sin(a), Math.cos(a), 0]
    const n = [-Math.sin(d) * Math.cos(a), -Math.sin(d) * Math.sin(a), Math.cos(d)]
    const u = [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)] // away from us
    const rJ = BODY_RADIUS_KM.Jupiter / AU_KM
    for (const [name, sv] of [['Io', jm.io], ['Europa', jm.europa], ['Ganymede', jm.ganymede], ['Callisto', jm.callisto]] as const) {
      const v = [sv.x, sv.y, sv.z]
      const dot = (w: number[]) => v[0] * w[0] + v[1] * w[1] + v[2] * w[2]
      const x = dot(e)
      const y = dot(n)
      const z = dot(u)
      const onDisk = Math.hypot(x, y) < rJ
      moons.push({ name, dx: (x / eq.dist / D) * 3600, dy: (y / eq.dist / D) * 3600, hidden: onDisk && z > 0, transit: onDisk && z < 0 })
    }
  }
  return {
    body,
    ra: eq.ra,
    dec: eq.dec,
    distKm,
    diameterArcsec,
    phaseFraction: ill.phase_fraction,
    brightLimbPa: ((chi % 360) + 360) % 360,
    northPa,
    mag: ill.mag,
    ringTilt: body === 'Saturn' && ill.ring_tilt != null ? ill.ring_tilt : null,
    moons,
  }
}

// ── Frames ───────────────────────────────────────────────────────────────────────────────────

export interface FrameOption {
  id: string
  label: string
  /** field, degrees */
  w: number
  h: number
  circular: boolean
  kind: 'scope' | 'lens' | 'binoculars' | 'photo'
  /** focal length (mm) for lenses and the telescope */
  focalMm: number | null
  /** true when the numbers rest on a stated typical value, not the user's own gear */
  assumed: boolean
}

export const LENSES_MM = [14, 24, 35, 50, 85, 135, 200] as const
/** Typical 10×50 binocular true field (most models are 6–6.5°). */
export const BINOCULAR_FIELD_DEG = 6.5

/** Sensor size in mm to frame camera lenses on: the user's camera, else a stated full-frame body. */
export function sensorFor(h: Hardware): { w: number; h: number; own: boolean } {
  if (h.mode === 'imaging' && h.pixelUm > 0 && h.sensorWidthPx > 0) return { w: (h.sensorWidthPx * h.pixelUm) / 1000, h: (h.sensorHeightPx * h.pixelUm) / 1000, own: true }
  return { w: 36, h: 24, own: false }
}

export const lensField = (sensorMm: number, focalMm: number) => (2 * Math.atan(sensorMm / 2 / focalMm)) / D

/** Every frame worth offering this user, their own instrument first. */
export function frameOptions(h: Hardware, optics: OpticsReadout): FrameOption[] {
  const out: FrameOption[] = []
  if (optics.kind === 'imaging') out.push({ id: 'scope', label: 'Your telescope', w: optics.fovWidthDeg, h: optics.fovHeightDeg, circular: false, kind: 'scope', focalMm: h.focalLengthMm, assumed: false })
  else if (optics.kind === 'visual') out.push({ id: 'scope', label: 'Your eyepiece', w: optics.trueFovDeg, h: optics.trueFovDeg, circular: true, kind: 'scope', focalMm: h.focalLengthMm, assumed: false })
  out.push({ id: 'binoculars', label: '10×50 binoculars', w: BINOCULAR_FIELD_DEG, h: BINOCULAR_FIELD_DEG, circular: true, kind: 'binoculars', focalMm: null, assumed: true })
  const s = sensorFor(h)
  for (const f of LENSES_MM) out.push({ id: `lens-${f}`, label: `${f} mm lens`, w: lensField(s.w, f), h: lensField(s.h, f), circular: false, kind: 'lens', focalMm: f, assumed: !s.own })
  return out
}

/** Up to this size (degrees) everything opens in the visitor's own instrument, even when it spills over. */
const OWN_FRAME_DEG = 5

/**
 * The frame to open with: the visitor's own instrument, with a mosaic or a tip when the object spills
 * over it. Only what is far too big for it, such as a constellation, opens with a lens. Without a
 * telescope it is binoculars, and a lens again for the biggest.
 */
export function defaultFrame(options: FrameOption[], extent: [number, number]): FrameOption {
  const big = Math.max(...extent)
  const scope = options.find((o) => o.kind === 'scope')
  if (scope && big <= Math.max(OWN_FRAME_DEG, Math.max(scope.w, scope.h) * 1.4)) return scope
  const pair = options.find((o) => o.kind === 'binoculars')
  if (!scope && pair && big <= pair.w) return pair
  const lenses = options.filter((o) => o.kind === 'lens')
  const fit = [...lenses].reverse().find((o) => Math.max(o.w, o.h) >= big * 1.1 && Math.min(o.w, o.h) >= Math.min(...extent) * 1.1)
  return fit ?? scope ?? lenses[0]
}

/** Angle in the unit that suits it: degrees, arcminutes or arcseconds. */
export const fmtAngle = (deg: number) => (deg >= 1 ? `${deg.toFixed(deg >= 10 ? 1 : 2)}°` : deg * 60 >= 1 ? `${(deg * 60).toFixed(1)}′` : `${(deg * 3600).toFixed(1)}″`)

/**
 * When the Moon spills over a frame, or only just fits: why, and what would show all of it with a
 * little sky around it. Null when it fits comfortably.
 */
export function moonTooBig(diameterArcsec: number, frame: Pick<FrameOption, 'w' | 'h' | 'circular' | 'focalMm'>, eyepieceMm: number): string | null {
  const moon = diameterArcsec / 3600
  const side = Math.min(frame.w, frame.h)
  if (moon <= side * 0.95) return null
  const over = moon > side
  const start = over
    ? `The Moon really is wider than this view: it spans ${fmtAngle(moon)} and the ${frame.circular ? 'field' : 'frame’s short side'} is ${fmtAngle(side)}.`
    : `The Moon fills this view almost edge to edge: it spans ${fmtAngle(moon)} of ${fmtAngle(side)}.`
  if (!frame.focalMm) return start
  const room = side / (moon * 1.15)
  if (frame.circular) return `${start} To see all of it, use an eyepiece of about ${Math.ceil(eyepieceMm / room)} mm or longer with the same apparent field.`
  return `${start} To fit all of it on this camera, use about ${Math.floor((frame.focalMm * room) / 10) * 10} mm of focal length or less (a focal reducer or a shorter telescope)${over ? ', or shoot a mosaic' : ''}.`
}

// ── Mosaics ──────────────────────────────────────────────────────────────────────────────────

export interface Panel {
  /** panel centre, RA degrees / Dec degrees */
  ra: number
  dec: number
  /** the camera's position angle at this panel's own centre, 0 to 360 (north through east) */
  pa: number
  corners: [number, number][]
  /** 1 = the left column with the camera's top up and east to the left */
  col: number
  /** 1 = the top row */
  row: number
}

export const DEFAULT_OVERLAP = 0.15
export const OVERLAP_RANGE = [0.05, 0.5] as const
export const MAX_PANELS_PER_SIDE = 10
/** Beyond this many panels a mosaic is no longer a sensible plan. */
export const MAX_PANELS = 60

/** Fewest columns and rows of fw × fh frames that cover a box (degrees), sharing `overlap` of each frame. */
export function mosaicGrid(box: [number, number], fw: number, fh: number, overlap = DEFAULT_OVERLAP): [number, number] {
  const count = (span: number, f: number) => (span <= f ? 1 : Math.ceil((span - f) / (f * (1 - overlap)) - 1e-9) + 1)
  return [count(box[0], fw), count(box[1], fh)]
}

/**
 * Panels that cover an extent of w × h degrees centred on (ra, dec), with the camera rotated by `pa`
 * (degrees, north through east): as many as it takes, or the chosen grid. The grid is laid out in the
 * rotated camera frame. North points a slightly different way at each panel (a lot near the poles),
 * so every panel carries its own position angle.
 */
export function mosaicPanels(
  raDeg: number,
  decDeg: number,
  box: [number, number],
  fw: number,
  fh: number,
  pa: number,
  { overlap = DEFAULT_OVERLAP, grid }: { overlap?: number; grid?: readonly [number, number] | null } = {},
): Panel[] {
  const p = pa * D
  const [cols, rows] = grid ?? mosaicGrid(box, fw, fh, overlap)
  if (cols * rows > 400) return []
  const rot = (cx: number, cy: number): [number, number] => [cx * Math.cos(p) + cy * Math.sin(p), -cx * Math.sin(p) + cy * Math.cos(p)]
  const out: Panel[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = ((cols - 1) / 2 - c) * fw * (1 - overlap)
      const cy = ((rows - 1) / 2 - r) * fh * (1 - overlap)
      const [ra, dec] = offsetToRaDec(raDeg, decDeg, ...rot(cx, cy))
      const up = offsetToRaDec(raDeg, decDeg, ...rot(cx, cy + 0.001))
      const angle = cx === 0 && cy === 0 ? ((pa % 360) + 360) % 360 : bearing(ra, dec, up[0], up[1])
      out.push({ ra, dec, pa: angle, corners: frameCorners(ra, dec, fw, fh, angle), col: c + 1, row: r + 1 })
    }
  }
  return out
}

/** Direction from one sky point to another, degrees north through east (0 to 360). */
export function bearing(ra1: number, dec1: number, ra2: number, dec2: number): number {
  const dRa = (ra2 - ra1) * D
  const y = Math.sin(dRa) * Math.cos(dec2 * D)
  const x = Math.cos(dec1 * D) * Math.sin(dec2 * D) - Math.sin(dec1 * D) * Math.cos(dec2 * D) * Math.cos(dRa)
  return (Math.atan2(y, x) / D + 360) % 360
}

/**
 * Size of the target along the camera's own axes (width, height in degrees) with the camera turned
 * to position angle `pa`. Elongated objects use their real ellipse; others their east–west × north–south box.
 */
export function boxAlongCamera(extent: [number, number], pa: number, shape?: { maj: number; min: number; pa: number } | null): [number, number] {
  if (shape) {
    const phi = (shape.pa - pa) * D // major axis, measured from the camera's up direction
    const a = shape.maj / 2
    const b = shape.min / 2
    return [2 * Math.hypot(a * Math.sin(phi), b * Math.cos(phi)), 2 * Math.hypot(a * Math.cos(phi), b * Math.sin(phi))]
  }
  const p = pa * D
  return [Math.abs(extent[0] * Math.cos(p)) + Math.abs(extent[1] * Math.sin(p)), Math.abs(extent[0] * Math.sin(p)) + Math.abs(extent[1] * Math.cos(p))]
}

// ── Planetary imaging ────────────────────────────────────────────────────────────────────────

/**
 * Common lucky-imaging rule of thumb: sample at a focal ratio of about 5 × the pixel size in µm
 * (about 3.5× in average seeing up to 7× in excellent seeing). Returns that f-ratio and the
 * Barlow (or reducer, below 1) that gets there from the telescope's own focal ratio.
 */
export function planetaryFRatio(pixelUm: number, focalRatio: number): { target: number; barlow: number } {
  const target = 5 * pixelUm
  return { target, barlow: target / Math.max(0.1, focalRatio) }
}

export const BARLOWS = [2, 2.5, 3, 4, 5] as const

/** Camera regions planetary imagers record instead of the whole sensor, pixels. */
export const CROPS: readonly (readonly [number, number])[] = [
  [1280, 960],
  [640, 480],
]

/**
 * The same telescope with a Barlow in it, recording only the middle `crop` of the sensor. A Barlow
 * multiplies the focal length, so the field shrinks and the focal ratio grows by the same factor; a
 * crop only makes the field smaller. Returns the gear and its readouts, for everything downstream.
 */
export function withBarlow(h: Hardware, optics: OpticsReadout, power: number, crop: readonly [number, number] | null): { hardware: Hardware; optics: OpticsReadout } {
  const hw: Hardware = { ...h, focalLengthMm: h.focalLengthMm * power }
  if (optics.kind === 'visual') {
    const magnification = optics.magnification * power
    return { hardware: hw, optics: { ...optics, magnification, exitPupilMm: optics.exitPupilMm / power, trueFovDeg: optics.trueFovDeg / power } }
  }
  if (optics.kind !== 'imaging') return { hardware: h, optics }
  if (crop) {
    hw.sensorWidthPx = Math.min(h.sensorWidthPx, crop[0])
    hw.sensorHeightPx = Math.min(h.sensorHeightPx, crop[1])
  }
  const scale = optics.scaleArcsecPerPx / power
  return {
    hardware: hw,
    optics: { ...optics, scaleArcsecPerPx: scale, focalRatio: optics.focalRatio * power, fovWidthDeg: (scale * hw.sensorWidthPx) / 3600, fovHeightDeg: (scale * hw.sensorHeightPx) / 3600 },
  }
}

/** The telescope entry of a frame list, redone for changed optics; lenses and binoculars stay as they are. */
export function withScope(options: readonly FrameOption[], h: Hardware, optics: OpticsReadout): FrameOption[] {
  const f = fieldOfView(optics)
  return options.map((o) => (o.kind === 'scope' ? { ...o, w: f.w, h: f.h, focalMm: h.focalLengthMm } : o))
}

/** Sidereal rotation periods, hours (Jupiter and Saturn System III). */
export const ROTATION_H: Partial<Record<SolarBodyName, number>> = { Jupiter: 9.925, Saturn: 10.656, Mars: 24.623 }

/**
 * Longest capture (seconds) before the planet's rotation smears detail at the disk centre by one
 * pixel: the centre moves π·D per rotation, so t = P · scale / (π · D). Longer captures need
 * derotation (for example WinJUPOS).
 */
export function rotationLimitSec(body: SolarBodyName, diameterArcsec: number, scaleArcsecPerPx: number): number | null {
  const p = ROTATION_H[body]
  if (!p || diameterArcsec <= 0) return null
  return (p * 3600 * scaleArcsecPerPx) / (Math.PI * diameterArcsec)
}
