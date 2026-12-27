// How long to expose, at which gain, and how many hours a target needs.
//  · Light from the sky: 1.83e9 × (pixel ÷ focal ratio)² × 10^(−0.4 m) × (filter width ÷ wavelength) photons
//    per pixel per second, from a zero-magnitude flux of 995 photons per second per cm² per ångström at 5500 Å.
//  · One photo is long enough when read noise adds little to the sky's own noise. At 5% extra the sky has
//    to give 1 ÷ (1.05² − 1) = 9.8 times the read noise squared.
//  · Total time: the signal-to-noise ratio of the parts worth planning for (targetGlow), over two pixels, or 2 arcseconds if that is more.
// Everything assumes clear air and typical glass. Good to about a factor of two, and shown as a guide.
import { brightHeart } from './reach'
import type { Hardware, TargetType } from './types'

const FLUX = 995 // photons / s / cm² / Å at magnitude 0
const GLASS = 0.85 // mirrors, lenses and windows
const FILTER_PEAK = 0.9
export const EXTRA_NOISE = 0.05

export type FilterId = 'None' | 'L' | 'R' | 'G' | 'B' | 'Hα' | 'OIII' | 'SII' | 'Dual-band'
export const LINE_FILTERS: readonly string[] = ['Hα', 'OIII', 'SII', 'Dual-band']
export const isLine = (f: string) => LINE_FILTERS.includes(f)

/** One gain or ISO setting of a camera. */
export interface GainMode {
  label: string
  readNoiseE: number
  /** largest signal a pixel holds at this setting, electrons; null when unknown */
  fullWellE: number | null
}
export interface CameraData {
  /** peak share of the light that is recorded */
  qe: number
  mono: boolean
  modes: GainMode[]
}

/** Typical published values for each kind of camera in the setup list. A visitor's own test beats them. */
const TYPICAL: Record<string, Omit<CameraData, 'mono'>> = {
  'smart-imx462': { qe: 0.8, modes: [{ label: 'set by the app', readNoiseE: 1, fullWellE: null }] },
  'planetary-2um': { qe: 0.83, modes: [{ label: 'gain 0', readNoiseE: 2.7, fullWellE: 11300 }, { label: 'about gain 200', readNoiseE: 0.9, fullWellE: 1100 }] },
  'osc-585': { qe: 0.9, modes: [{ label: 'gain 0', readNoiseE: 7, fullWellE: 40000 }, { label: 'about gain 250', readNoiseE: 0.9, fullWellE: 2200 }] },
  'osc-533': { qe: 0.8, modes: [{ label: 'gain 0', readNoiseE: 3.6, fullWellE: 50000 }, { label: 'about gain 100', readNoiseE: 1.5, fullWellE: 15800 }] },
  'osc-apsc': { qe: 0.8, modes: [{ label: 'gain 0', readNoiseE: 3.3, fullWellE: 50000 }, { label: 'about gain 100', readNoiseE: 1.5, fullWellE: 15800 }] },
  'mono-apsc': { qe: 0.9, modes: [{ label: 'gain 0', readNoiseE: 3.3, fullWellE: 50000 }, { label: 'about gain 100', readNoiseE: 1.5, fullWellE: 15800 }] },
  'dslr-apsc': { qe: 0.5, modes: [{ label: 'ISO 200', readNoiseE: 3, fullWellE: 17000 }, { label: 'ISO 800', readNoiseE: 2.2, fullWellE: 4300 }] },
  'ff-mirrorless': { qe: 0.55, modes: [{ label: 'ISO 100', readNoiseE: 5, fullWellE: 90000 }, { label: 'about ISO 640', readNoiseE: 1.8, fullWellE: 14500 }] },
}
export function typicalCamera(h: Pick<Hardware, 'cameraId'>, customMono = false): CameraData {
  const t = TYPICAL[h.cameraId ?? '']
  return t ? { ...t, mono: h.cameraId!.startsWith('mono') } : { qe: 0.7, mono: customMono || (h.cameraId?.startsWith('mono') ?? false), modes: [{ label: 'your usual setting', readNoiseE: 2, fullWellE: null }] }
}

/** Share of the opening left by the secondary mirror, for the kinds of telescope that have one. */
const openShare = (h: Pick<Hardware, 'telescopeId'>) => (/^(sct|newt)/.test(h.telescopeId ?? '') ? 0.88 : /^dob/.test(h.telescopeId ?? '') ? 0.94 : 1)

/** Width of light one pixel records, ångström. */
function width(filter: string, mono: boolean, nm: number): number {
  if (isLine(filter)) return nm * 10
  if (filter === 'L' || filter === 'None') return mono ? 3000 : 1000
  return 1000
}
/** Share of a color camera's pixels that see the light in question. */
const pixelShare = (filter: string, mono: boolean) => (mono || filter === 'None' || filter === 'L' ? 1 : filter === 'Hα' || filter === 'SII' ? 0.25 : filter === 'Dual-band' ? 1 / 3 : 0.4)

export interface Rig {
  hardware: Pick<Hardware, 'apertureMm' | 'focalLengthMm' | 'pixelUm' | 'telescopeId'>
  qe: number
  mono: boolean
  filter: string
  /** width of a line filter, nm */
  nm: number
}
/** Electrons per second per square arcsecond from a glow of `mag` per square arcsecond, spread evenly over the colors. */
function rate(rig: Rig, mag: number, angstrom = width(rig.filter, rig.mono, rig.nm)): number {
  const cm2 = (Math.PI / 4) * (rig.hardware.apertureMm / 10) ** 2 * openShare(rig.hardware)
  return FLUX * 10 ** (-0.4 * mag) * cm2 * angstrom * rig.qe * GLASS * (rig.filter === 'None' ? 1 : FILTER_PEAK)
}
export const pixelScale = (h: Pick<Hardware, 'pixelUm' | 'focalLengthMm'>) => (206.265 * h.pixelUm) / Math.max(1, h.focalLengthMm)
/** Sky light in one pixel, electrons per second. */
export const skyRate = (rig: Rig, skyMag: number) => rate(rig, skyMag) * pixelScale(rig.hardware) ** 2

/** Shortest photo in which read noise adds no more than the given share of extra noise, seconds. */
export const shortestPhoto = (readNoiseE: number, sky: number, extra = EXTRA_NOISE) => readNoiseE ** 2 / (sky * ((1 + extra) ** 2 - 1))
/** Extra noise from reading out, when photos are only this long. */
export const extraNoise = (readNoiseE: number, sky: number, sec: number) => Math.sqrt(1 + readNoiseE ** 2 / (sky * sec)) - 1

const NEAT = [1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600]
/** Photos under half a minute lose too much of the night to the pause after each one. */
const SHORTEST = 30

export interface PhotoAdvice {
  mode: GainMode
  /** suggested length, seconds */
  sec: number
  /** what the read-noise rule asks for, seconds */
  ideal: number
  /** the mount or the visitor stops it short of the ideal */
  short: boolean
  /** extra noise at the suggested length, 0.05 = 5% */
  extra: number
  /** the setting beats the others by holding brighter stars, or by needing shorter photos */
  why: 'only' | 'stars' | 'short'
}

/**
 * The best setting and length: among settings whose ideal length the mount allows, the one that holds the
 * brightest stars at that length; when none fits, the one with the least read noise.
 */
export function photoAdvice(modes: readonly GainMode[], sky: number, longest: number, shortest = SHORTEST): PhotoAdvice {
  const all = modes.map((mode) => {
    const ideal = shortestPhoto(mode.readNoiseE, sky)
    const neat = NEAT.find((s) => s >= Math.max(shortest, ideal) * 0.97) ?? 600
    const sec = Math.min(neat, longest)
    return { mode, ideal, sec, short: ideal > longest * 1.03, extra: extraNoise(mode.readNoiseE, sky, sec), room: (mode.fullWellE ?? 0) / Math.max(Math.min(shortest, longest), Math.min(ideal, longest)) }
  })
  const fit = all.filter((a) => !a.short)
  const pick = fit.length ? fit.reduce((a, b) => (b.room > a.room ? b : a)) : all.reduce((a, b) => (b.mode.readNoiseE < a.mode.readNoiseE ? b : a))
  const { mode, sec, ideal, short, extra } = pick
  return { mode, sec, ideal, short, extra, why: modes.length < 2 ? 'only' : fit.length ? 'stars' : 'short' }
}

export type Goal = 'first' | 'good' | 'deep'
/** Signal-to-noise ratio wanted in the faint outer parts. */
export const GOAL_SNR: Record<Goal, number> = { first: 3, good: 6, deep: 12 }
const PATCH = 2
const GLOWS: readonly (TargetType | null)[] = ['emission', 'planetary', 'snr', 'nebula']
export const glows = (type: TargetType | null) => GLOWS.includes(type)
/** Typical brightness of the parts people want to see, where the catalogue doesn't help. */
const PLAIN: Partial<Record<TargetType, number>> = { galaxy: 24.4, emission: 22.9, nebula: 23.2, reflection: 23.8, snr: 22.9, planetary: 22, globular: 22, 'dark-nebula': 24.4 }
/** The faintest level worth planning for. A big target's average already holds its faintest edge, so going fainter still would ask for light nobody waits for. */
const FAINTEST: Partial<Record<TargetType, number>> = { ...PLAIN, planetary: 22.9 }
/** The brightest level worth planning for: a photo that only reaches the core stops too soon. */
const BRIGHTEST: Partial<Record<TargetType, number>> = { galaxy: 23, emission: 22, nebula: 22.5, reflection: 23, snr: 22, planetary: 22, globular: 22 }
/** From the average to the outer parts. */
const OUTER: Partial<Record<TargetType, number>> = { galaxy: 2, emission: 0.1, nebula: 0.1, snr: 1, planetary: 1, globular: 1, reflection: 1 }
/** Glowing gas by Sharpless's brightness class, about 190, 150 and 85 rayleighs. */
const SHARPLESS = { 3: 22.7, 2: 23, 1: 23.6 } as const

/** Brightness of the parts to plan for, mag per square arcsecond, or null for targets made of single stars. */
export function targetGlow(type: TargetType | null, mag: number | null, size: readonly [number, number] | null, sharpless: 1 | 2 | 3 | null = null, id = ''): { mag: number; from: 'catalogue' | 'sharpless' | 'typical' | 'heart' } | null {
  if (!type || PLAIN[type] == null) return null
  const heart = brightHeart(id)
  if (heart != null) return { mag: heart, from: 'heart' }
  const known = sharpless && glows(type) && type !== 'planetary' ? SHARPLESS[sharpless] : null
  const faintest = known ?? FAINTEST[type]!
  if (mag != null && size && size[0] > 0 && size[1] > 0 && type !== 'dark-nebula') {
    const sb = mag + 2.5 * Math.log10((Math.PI / 4) * size[0] * size[1] * 3600)
    // Far outside this range the listed magnitude belongs to a star inside it, or the size to its faintest edge.
    if (sb > 16 && sb < 25.5 && sb + OUTER[type]! < faintest) return { mag: Math.max(BRIGHTEST[type]!, sb + OUTER[type]!), from: 'catalogue' }
  }
  return known ? { mag: known, from: 'sharpless' } : { mag: PLAIN[type]!, from: 'typical' }
}

/** More than this for one frame and hardly anyone finishes it. */
export const PRACTICAL_HOURS = 60

/** Hours of light for this goal with this filter; each filter of a set needs its own. */
export function hoursNeeded(o: { rig: Rig; type: TargetType | null; glow: number; sky: number; readNoiseE: number; sec: number; goal: Goal }): number {
  const { rig } = o
  const scale = pixelScale(rig.hardware)
  // A glowing nebula sends its light in a few narrow lines: about half of what the eye's range holds reaches
  // any one color or line filter, however wide it is. Everything else shines across the whole range.
  const all = rig.filter === 'None' || rig.filter === 'L'
  const signal = rate(rig, o.glow, glows(o.type) ? (all && rig.mono ? 880 : 440) : width(rig.filter, rig.mono, rig.nm))
  const noise = signal + rate(rig, o.sky) + o.readNoiseE ** 2 / (Math.max(0.1, o.sec) * scale ** 2)
  const area = Math.max(PATCH, 2 * scale) ** 2 * (all && glows(o.type) && !rig.mono ? 1 / 3 : pixelShare(rig.filter, rig.mono))
  return (GOAL_SNR[o.goal] ** 2 * noise) / (signal ** 2 * area) / 3600
}

/** Below these a stack looks rough, however fast the light comes in: too few photos to clean up satellites and noise. */
const LEAST_HOURS: Record<Goal, number> = { first: 0.5, good: 1, deep: 2 }

/** Round to a length people plan with. */
export const neatHours = (h: number) => (h < 0.5 ? 0.5 : h < 3 ? Math.round(h * 2) / 2 : h < 20 ? Math.round(h) : h < 100 ? Math.round(h / 5) * 5 : Math.round(h / 10) * 10)

/** How many of the coming nights it takes if all are clear; null when they don't suffice. */
export function nightsFor(hours: number, perNight: readonly number[]): number | null {
  let sum = 0
  let n = 0
  for (const h of perNight) {
    if (h < 0.5) continue
    sum += h
    n++
    if (sum >= hours) return n
  }
  return null
}

/** Longest a small telescope that picks its own settings exposes, and the shortest it is worth asking for. */
const SMART_PHOTO = { longest: 60, shortest: 10 } as const

export interface PhotoTime {
  /** sky light in one pixel, electrons per second */
  light: number
  photo: PhotoAdvice
  /** hours for the goal, all panels; null for targets made of single stars */
  hours: number | null
  /** more than anyone finishes from here */
  never: boolean
}

/**
 * Photo length and total hours for one target. The Photos step and the object card both ask here, so
 * they always tell the same story.
 */
export function photoTime(o: {
  target: { id: string; type: TargetType | null; mag: number | null; size: readonly [number, number] | null; sharpless?: 1 | 2 | 3 | null }
  hardware: Hardware
  camera: Pick<CameraData, 'qe' | 'mono'>
  modes: readonly GainMode[]
  filter: string
  nm: number
  /** sky behind the target now, and without the Moon, mag per square arcsecond */
  sky: number
  darkSky: number
  longest: number
  goal: Goal
  panels?: number
}): PhotoTime {
  const smart = o.hardware.telescopeId?.startsWith('smart') ?? false
  const rig: Rig = { hardware: o.hardware, qe: o.camera.qe, mono: o.camera.mono, filter: o.filter, nm: o.nm }
  const light = skyRate(rig, o.sky)
  const advise = (rate: number) => photoAdvice(o.modes, rate, smart ? Math.min(SMART_PHOTO.longest, o.longest) : o.longest, smart ? SMART_PHOTO.shortest : undefined)
  const photo = advise(light)
  const glow = targetGlow(o.target.type, o.target.mag, o.target.size, o.target.sharpless ?? null, o.target.id)
  if (!glow) return { light, photo, hours: null, never: false }
  // The hours are for a sky without the Moon, so they take the photos of such a night and don't change with tonight's Moon.
  const calm = o.sky === o.darkSky ? photo : advise(skyRate(rig, o.darkSky))
  const one = Math.max(LEAST_HOURS[o.goal], hoursNeeded({ rig, type: o.target.type, glow: glow.mag, sky: o.darkSky, readNoiseE: calm.mode.readNoiseE, sec: calm.sec, goal: o.goal }))
  return { light, photo, hours: neatHours(one * (o.panels ?? 1)), never: neatHours(one) > PRACTICAL_HOURS }
}

/** Targets with a heart so bright that the usual photos burn it out: a few short ones, blended in later, save it. */
export function coreShots(id: string, sec: number): { what: string; sec: number; count: number } | null {
  const what = { M42: 'the Trapezium in its heart', M31: 'its bright core' }[id]
  if (!what || sec < 20) return null
  return { what, sec: sec >= 60 ? 10 : 5, count: 20 }
}
