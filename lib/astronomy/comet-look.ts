// How big a comet is likely to look to a camera, and which way its tail points: for drawing it, since
// no survey has a photo of a comet at tonight's place.
//
// Glow (coma): Andreas Kammerer's formula from the comet's brightness and its distance from the Sun,
// as published by Project Pluto (projectpluto.com/update7b.htm). It was made from bright comets seen
// by eye. Cameras record about twice that for faint ones: median of nine comets measured in
// 2025–2026 by the comet section of the German amateur astronomers (fg-kometen.vdsastro.de).
// Tail: the same source's formula for bright comets. For faint ones it gives a tenth or less of what
// cameras record, so there we use our own fit to that section's lengths for eight of the comets,
// 1.4 to 5.5 AU from the Sun: all eight within a factor of 1.6, a ninth (C/2023 R1) four times shorter.
import { Body, HelioVector, type Observer } from 'astronomy-engine'
import type { Vec3 } from './ephemeris'
import { heliocentric, smallBodyAt, type SmallBody } from './small-bodies'
import { compassText } from './star-hop'

const D = Math.PI / 180
const AU_KM = 149597870.7

export interface CometLook {
  /** width of the glow, degrees */
  coma: number
  /** length of the tail as seen from here, degrees */
  tail: number
  /** which way it points, degrees from north through east */
  tailPa: number
  /** points along the tail from the head outwards, RA and Dec in degrees */
  path: [number, number][]
}

/** Width of the glow, km. `bright` is the magnitude it would have 1 AU from us. */
export function comaKm(bright: number, r: number): number {
  const seen = 10 ** (-0.0033 * bright * bright - 0.07 * bright + 3.25) * (1 - 10 ** (-2 * r)) * (1 - 10 ** -r) * 1e3
  return seen * (1 + Math.min(1, Math.max(0, (bright - 8) / 4)))
}
/** Length of the tail in space, km. */
export function tailKm(bright: number, r: number): number {
  const visual = 10 ** (-0.0075 * bright * bright - 0.19 * bright + 2.1) * (1 - 10 ** (-4 * r)) * (1 - 10 ** (-2 * r)) * 1e6
  return Math.max(visual, 6.6e4 * Math.min(6, r) ** 3)
}

export function cometLook(b: SmallBody, date: Date, obs: Observer): CometLook {
  const now = smallBodyAt(b, date, obs)
  const bright = b.m + b.k * Math.log10(now.sun)
  const e = HelioVector(Body.Earth, date)
  const h = heliocentric(b, 2451545 + e.t.tt)
  const from: Vec3 = [e.x, e.y, e.z]
  // Straight away from the Sun: head at 1, the far end at 1 + length / distance.
  const reach = tailKm(bright, now.sun) / AU_KM / now.sun
  const see = (f: number): [number, number] => {
    const v = [0, 1, 2].map((i) => h[i] * (1 + reach * f) - from[i])
    return [(Math.atan2(v[1], v[0]) / D + 360) % 360, Math.asin(v[2] / Math.hypot(...v)) / D]
  }
  const raw = Array.from({ length: 9 }, (_, i) => see(i / 8))
  // Start exactly at the position used everywhere else, which allows for light time and the place on Earth.
  const shift = [now.ra * 15 - raw[0][0], now.dec - raw[0][1]]
  const path = raw.map(([a, d]): [number, number] => [(a + shift[0] + 360) % 360, d + shift[1]])
  const [a0, d0] = path[0].map((x) => x * D)
  const [a1, d1] = path[8].map((x) => x * D)
  const east = Math.cos(d1) * Math.sin(a1 - a0)
  const north = Math.sin(d1) * Math.cos(d0) - Math.cos(d1) * Math.sin(d0) * Math.cos(a1 - a0)
  const ahead = Math.sin(d1) * Math.sin(d0) + Math.cos(d1) * Math.cos(d0) * Math.cos(a1 - a0)
  return {
    coma: (2 * Math.atan(comaKm(bright, now.sun) / 2 / (now.earth * AU_KM))) / D,
    tail: Math.atan2(Math.hypot(east, north), ahead) / D,
    tailPa: (Math.atan2(east, north) / D + 360) % 360,
    path,
  }
}

/** The tail points nearly away from us and stays inside the glow. */
export const tailHidden = (c: CometLook) => c.tail < c.coma * 0.6

const roughly = (deg: number) => {
  const m = deg * 60
  return m >= 90 ? `${m >= 600 ? Math.round(deg) : deg.toFixed(1)}°` : m >= 2 ? `${Math.round(m)}′` : `${m.toFixed(1)}′`
}
export const comaText = (c: CometLook) => `about ${roughly(c.coma)} wide`
export const tailText = (c: CometLook) => (tailHidden(c) ? 'mostly behind the glow, seen end on' : `about ${roughly(c.tail)} long, toward ${compassText(c.tailPa)} (${Math.round(c.tailPa) % 360}°)`)

/** How far the frame reaches from its middle in the tail's direction, degrees. */
export function roomForTail(c: CometLook, f: { w: number; h: number; circular: boolean }, pa: number): number {
  if (f.circular) return f.w / 2
  const t = (c.tailPa - pa) * D
  return Math.min(f.w / 2 / Math.max(1e-9, Math.abs(Math.sin(t))), f.h / 2 / Math.max(1e-9, Math.abs(Math.cos(t))))
}
