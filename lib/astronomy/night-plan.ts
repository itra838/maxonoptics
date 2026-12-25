// Fit several targets into one night: which to shoot when, in which order, and where the mount has to
// flip. Each target gets one unbroken stretch in the dark above the lowest useful altitude. The
// split favours height (less air to look through) and hours without moonlight, and shares the night fairly, unless a target
// already has a planned length: those get their time first, and the rest share what is left. Hours the
// forecast calls cloudy are left out, and with a camera a stretch stays on one side of the meridian
// where that costs little. Pure and deterministic.
import { Body, Illumination, Rotation_EQJ_EQD, SiderealTime, SphereFromVector, RotateVector, Vector, type Observer } from 'astronomy-engine'
import { SOLAR_SYSTEM } from './catalog'
import { horizonAltitude, type Horizon } from './horizon'
import { bodyAltAz, eqjToHorMatrix, eqjVector, fixedAltAz, separationDeg, sunAltitude, type NightWindow } from './ephemeris'
import { pace } from './sky-brightness'

export interface NightTarget {
  uid: string
  id: string
  /** J2000, hours and degrees; null for the Moon and planets */
  ra: number | null
  dec: number | null
  /** planned length in hours, or null for a fair share of the night */
  wantHours: number | null
  /** longest useful stretch without a planned length: the Moon and planets don't need half the night */
  capHours?: number
  /** only narrow filters planned: moonlight hardly matters, so height decides */
  narrow?: boolean
}

/** Why a target got no time: clouds, up too briefly, never high enough, never up in the dark, or the others took it. */
export type NoTime = 'clouds' | 'short' | 'low' | 'never' | 'taken'

export interface NightRow {
  uid: string
  /** altitude at every `times` entry, degrees */
  alt: number[]
  /** suggested stretch, null when it doesn't fit or never gets high enough */
  start: Date | null
  end: Date | null
  /** hours in the dark above the lowest altitude, whole night */
  upHours: number
  /** highest point in the dark */
  peak: { t: Date; alt: number } | null
  /** crossing the meridian (highest, due south or north) during the night */
  transit: Date | null
  /** the crossing falls inside the suggested stretch: an equatorial mount must flip */
  flip: boolean
  /** why there is no stretch; null when there is one */
  why: NoTime | null
}

export interface NightTimeline {
  times: Date[]
  sunAlt: number[]
  darkStart: Date
  darkEnd: Date
  /** rows in list order */
  rows: NightRow[]
  /** uids in the order to shoot them; those without a stretch are left out */
  order: string[]
  /** 'avoided': the cloudy hours are left out. 'all': every hour that would do is cloudy, so the plan ignores the clouds. Null: none, or no forecast */
  clouds: 'avoided' | 'all' | null
  /** too cloudy, at every `times` entry */
  cloudy: boolean[]
}

const STEP_MIN = 5
const STEP = STEP_MIN * 60000
/** Under 20 minutes a target isn't worth the slew and the focusing. */
const MIN_SLOTS = 4
/** Sun altitude under which stars and brighter deep-sky objects can be pointed at (civil dusk). */
export const DARK_ENOUGH = -6
/** Minutes for planned photos outrank everything without a plan. */
const PLANNED_FIRST = 1000
/** What a meridian flip costs in the comparison: about the 10 minutes it takes. */
const FLIP_SLOTS = 2

/** How far down the Sun has to be before the Moon or a planet is worth pointing at, degrees. The bright ones show in twilight. */
const SOLAR_SUN: Record<string, number> = { moon: -0.8, venus: -0.8, mercury: -4, jupiter: -3, mars: -6, saturn: -6, uranus: -12, neptune: -12 }
export const solarSunLimit = (id: string): number | null => SOLAR_SUN[id] ?? null

/** Right ascension and declination of date, from J2000: 26 years of precession move the meridian crossing. */
function ofDate(ra: number, dec: number, date: Date): { ra: number; dec: number } {
  const [x, y, z] = eqjVector(ra, dec)
  const s = SphereFromVector(RotateVector(Rotation_EQJ_EQD(date), new Vector(x, y, z, { date } as never)))
  return { ra: ((s.lon / 15) % 24 + 24) % 24, dec: s.lat }
}

/** The upper meridian crossing of a fixed J2000 position nearest to `near`. */
export function transitNear(ra: number, dec: number, near: Date, obs: Observer): Date {
  const now = ofDate(ra, dec, near)
  let h = (now.ra - SiderealTime(near) - obs.longitude / 15) % 24
  if (h > 12) h -= 24
  if (h < -12) h += 24
  return new Date(near.getTime() + (h / 1.00273791) * 3600000)
}

export function planNight(
  targets: readonly NightTarget[],
  window: NightWindow,
  obs: Observer,
  opts: {
    minAlt: number
    order: 'best' | 'mine'
    changeoverMin: number
    horizon?: Horizon | null
    /** true while the forecast calls the sky too cloudy */
    cloudy?: ((t: Date) => boolean) | null
    /** the mount flips at the meridian: true keeps stretches off it where that is cheap, false never reports one */
    flips?: boolean
    /** sky overhead without the Moon, mag per square arcsecond: with it, moonlit hours count for less, as in the Time step */
    sqm?: number
  },
): NightTimeline {
  const cloudy = opts.cloudy
  if (cloudy) {
    const clear = fitNight(targets, window, obs, { ...opts, cloudy })
    // A plan for a night that is clouded over is still worth having: forecasts change.
    if (clear.order.length || clear.clouds == null || clear.rows.every((r) => r.why !== 'clouds')) return clear
    return { ...fitNight(targets, window, obs, { ...opts, cloudy: null }), clouds: 'all', cloudy: clear.cloudy }
  }
  return fitNight(targets, window, obs, opts)
}

function fitNight(targets: readonly NightTarget[], window: NightWindow, obs: Observer, opts: Parameters<typeof planNight>[3]): NightTimeline {
  const d0 = window.darkStart.getTime()
  const d1 = window.darkEnd.getTime()
  const from = Math.floor(Math.min(d0, window.sunset?.getTime() ?? d0) / STEP) * STEP
  const to = Math.ceil(Math.max(d1, window.sunrise?.getTime() ?? d1) / STEP) * STEP
  const times: Date[] = []
  for (let t = from; t <= to; t += STEP) times.push(new Date(t))
  const mats = times.map((t) => eqjToHorMatrix(t, obs))
  const n = times.length
  const sunAlt = times.map((t) => sunAltitude(t, obs))
  const inWindow = times.map((t) => t.getTime() >= d0 && t.getTime() <= d1)
  // Where the night never gets dark the window is only "the darkest part", which can be broad daylight:
  // stars and deep-sky objects need the Sun at least 6° down. The Moon and planets don't wait for full
  // darkness: each has its own limit, from sunset to sunrise.
  const darkFor = targets.map((t) => {
    const limit = solarSunLimit(t.id)
    return inWindow.map((w, i) => (limit == null ? w && sunAlt[i] <= DARK_ENOUGH : sunAlt[i] <= limit))
  })
  const cloud = times.map((t) => opts.cloudy?.(new Date(t.getTime() + STEP / 2)) ?? false)
  const mid = new Date((d0 + d1) / 2)

  const paths = targets.map((t) => {
    const body = SOLAR_SYSTEM.find((s) => s.id === t.id)?.body
    if (body) return times.map((d) => bodyAltAz(body, d, obs))
    if (t.ra == null || t.dec == null) return times.map(() => ({ alt: -90, az: 0 }))
    return mats.map((m) => fixedAltAz(t.ra!, t.dec!, m))
  })
  const alts = paths.map((p) => p.map((x) => x.alt))
  const clear = paths.map((p) => (opts.horizon?.length ? p.map((x) => x.alt >= horizonAltitude(opts.horizon, x.az)) : null))

  // Best unbroken stretch of each target inside every [i, j): its worth and where it starts and ends.
  const gap = Math.round(opts.changeoverMin / STEP_MIN)
  const transits = targets.map((t, k): Date | null => {
    let at: Date | null = null
    if (t.ra != null && t.dec != null) at = transitNear(t.ra, t.dec, mid, obs)
    else {
      let top = 0
      for (let i = 1; i < n; i++) if (alts[k][i] > alts[k][top]) top = i
      if (top > 0 && top < n - 1) at = times[top]
    }
    return at && at.getTime() >= from && at.getTime() <= to ? at : null
  })
  // The worth of a moment: how fast light adds up then, or simply the height for what moonlight doesn't spoil.
  const moon = opts.sqm != null && targets.some((t) => solarSunLimit(t.id) == null && !t.narrow) ? times.map((t) => bodyAltAz('Moon', t, obs)) : null
  const phase = moon ? Illumination(Body.Moon, mid).phase_angle : 0
  const worthAt = (k: number, i: number): number => {
    const { alt, az } = paths[k][i]
    if (!moon || solarSunLimit(targets[k].id) != null || targets[k].narrow) return Math.sin((Math.max(1, alt) * Math.PI) / 180)
    const m = moon[i]
    return pace({ alt, sunAlt: sunAlt[i], moonAlt: m.alt, moonSep: separationDeg(alt, az, m.alt, m.az), moonPhase: phase }, opts.sqm!)
  }
  const tables = targets.map((t, k) => {
    const up = alts[k].map((a, i) => darkFor[k][i] && a >= opts.minAlt && (clear[k]?.[i] ?? true))
    const ok = up.map((u, i) => u && !cloud[i])
    // The meridian as a slot number: a stretch that runs over it costs a flip.
    const noon = opts.flips && transits[k] ? Math.round((transits[k]!.getTime() - from) / STEP) : -1
    /** Worth of the slots from the best start up to e, and that start. */
    const upTo = (run: number, e: number): { v: number; a: number } => {
      const a = Math.max(run, e - cap)
      let best = { v: 0, a: e }
      for (const s of noon > a && noon < e ? [a, noon] : [a]) {
        if (e - s < MIN_SLOTS) continue
        const v = Math.max(1e-6, sum[e] - sum[s] - (noon > s && noon < e ? flipCost : 0))
        if (v > best.v) best = { v, a: s }
      }
      return best
    }
    const value = ok.map((o, i) => (o ? worthAt(k, i) : 0))
    const flipCost = FLIP_SLOTS * (value[noon] || 1)
    const sum = new Float64Array(n + 1)
    for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + value[i]
    const long = t.wantHours || t.capHours
    const cap = long ? Math.max(MIN_SLOTS, Math.ceil((long * 60) / STEP_MIN)) : n
    const stretch = (i: number, j: number): { v: number; a: number; b: number } => {
      let best = { v: 0, a: i, b: i }
      let run = i
      for (let e = i + 1; e <= j; e++) {
        if (!ok[e - 1]) {
          run = e
          continue
        }
        const { v, a } = upTo(run, e)
        if (v > best.v + 1e-9) best = { v, a, b: e }
      }
      return best
    }
    // Same, for every pair at once (the search below asks for all of them).
    const weight = t.wantHours ? PLANNED_FIRST : 1
    const worth = new Float32Array((n + 1) * (n + 1))
    for (let i = 0; i < n; i++) {
      let run = i
      let v = 0
      for (let e = i + 1; e <= n; e++) {
        if (!ok[e - 1]) run = e
        else v = Math.max(v, upTo(run, e).v)
        worth[i * (n + 1) + e] = weight * Math.sqrt(v)
      }
    }
    const free = ok.filter(Boolean).length
    let run = 0
    let longest = 0
    for (const u of up) longest = Math.max(longest, (run = u ? run + 1 : 0))
    run = 0
    let gapLen = 0
    for (const o of ok) gapLen = Math.max(gapLen, (run = o ? run + 1 : 0))
    let mass = 0
    for (let i = 0; i < n; i++) if (ok[i]) mass += i
    return { stretch, worth, up: up.filter(Boolean).length, longest, gap: gapLen, centre: free ? mass / free : 0 }
  })

  /** Best way to cut the night for a given order: the total worth and the cut points. */
  const solve = (order: readonly number[]) => {
    const K = order.length
    let prev = new Float64Array(n + 1)
    const cuts: Int16Array[] = []
    for (let k = 0; k < K; k++) {
      const cur = new Float64Array(n + 1)
      const cut = new Int16Array(n + 1)
      const w = tables[order[k]].worth
      for (let j = 0; j <= n; j++) {
        let bv = -1
        for (let i = 0; i <= j; i++) {
          const s = k > 0 ? Math.min(j, i + gap) : i
          const v = prev[i] + (s < j ? w[s * (n + 1) + j] : 0)
          if (v > bv + 1e-9) {
            bv = v
            cut[j] = i
          }
        }
        cur[j] = bv
      }
      cuts.push(cut)
      prev = cur
    }
    const spans: [number, number][] = new Array(K)
    let j = n
    for (let k = K - 1; k >= 0; k--) {
      const i = cuts[k][j]
      spans[k] = [k > 0 ? Math.min(j, i + gap) : i, j]
      j = i
    }
    return { value: K ? prev[n] : 0, spans }
  }

  let order = targets.map((_, i) => i).filter((i) => tables[i].gap >= MIN_SLOTS)
  let plan: ReturnType<typeof solve>
  if (opts.order === 'best') {
    // Setting objects first, rising ones last; then try swapping neighbours while that helps.
    order.sort((a, b) => tables[a].centre - tables[b].centre || a - b)
    plan = solve(order)
    for (let pass = 0, better = order.length <= 10; better && pass < 4; pass++) {
      better = false
      for (let i = 0; i + 1 < order.length; i++) {
        const alt = [...order]
        ;[alt[i], alt[i + 1]] = [alt[i + 1], alt[i]]
        const p = solve(alt)
        if (p.value > plan.value + 1e-6) {
          order = alt
          plan = p
          better = true
        }
      }
    }
  } else plan = solve(order)

  const placed = new Map<number, { a: number; b: number }>()
  for (;;) {
    placed.clear()
    order.forEach((k, i) => {
      const s = tables[k].stretch(...plan.spans[i])
      if (s.b > s.a) placed.set(k, s)
    })
    // Targets that got nothing still cost a change of target: leave them out and share the night again.
    if (placed.size === order.length) break
    order = order.filter((k) => placed.has(k))
    plan = solve(order)
  }

  const rows = targets.map((t, k): NightRow => {
    const p = placed.get(k)
    const solar = solarSunLimit(t.id) != null
    const start = p ? new Date(solar ? times[p.a].getTime() : Math.max(d0, times[p.a].getTime())) : null
    const end = p ? new Date(solar ? times[p.b - 1].getTime() + STEP : Math.min(d1, times[p.b - 1].getTime() + STEP)) : null
    let peak: NightRow['peak'] = null
    for (let i = 0; i < n; i++) if (darkFor[k][i] && alts[k][i] > 0 && (clear[k]?.[i] ?? true) && (!peak || alts[k][i] > peak.alt)) peak = { t: times[i], alt: alts[k][i] }
    const transit = transits[k]
    const x = tables[k]
    const why = p ? null : !peak ? 'never' : peak.alt < opts.minAlt ? 'low' : x.longest < MIN_SLOTS ? 'short' : x.gap < MIN_SLOTS ? 'clouds' : 'taken'
    return {
      uid: t.uid,
      alt: alts[k],
      start,
      end,
      upHours: (tables[k].up * STEP_MIN) / 60,
      peak,
      transit,
      // Within a few minutes of either end the mount simply starts, or stays, on one side.
      flip: opts.flips !== false && !!transit && !!start && !!end && +transit - +start > STEP && +end - +transit > STEP,
      why,
    }
  })
  return { times, sunAlt, darkStart: window.darkStart, darkEnd: window.darkEnd, rows, order: order.filter((k) => placed.has(k)).map((k) => targets[k].uid), clouds: cloud.some((c, i) => c && sunAlt[i] < -0.8) ? 'avoided' : null, cloudy: cloud }
}
