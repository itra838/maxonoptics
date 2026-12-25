// Altitude through the night and through the year, for the target planner charts. Pure and
// deterministic; works for fixed objects (RA/Dec) and Solar System bodies alike.
import type { Observer } from "astronomy-engine";
import { SOLAR_SYSTEM } from "./catalog";
import {
  bodyAltAz,
  eqjToHorMatrix,
  fixedAltAz,
  nightWindow,
  sunAltitude,
  type NightWindow,
} from "./ephemeris";
import { horizonAltitude, type Horizon } from "./horizon";
import { zonedToUtc } from "./time";

export type AltitudeFn = (date: Date) => number;

/** Altitude function for a planner target: RA/Dec for deep-sky, live ephemeris for Moon and planets. */
export function altitudeFnFor(
  target: { id: string; ra?: number; dec?: number },
  obs: Observer,
): AltitudeFn | null {
  const solar = SOLAR_SYSTEM.find((s) => s.id === target.id);
  if (solar) return (d) => bodyAltAz(solar.body, d, obs).alt;
  if (target.ra == null || target.dec == null) return null;
  const { ra, dec } = target;
  return (d) => fixedAltAz(ra, dec, eqjToHorMatrix(d, obs)).alt;
}

/** True while a target clears the visitor's own horizon; undefined when none is set (nothing to check). */
export type ClearFn = (date: Date) => boolean;
export function clearFnFor(
  target: { id: string; ra?: number | null; dec?: number | null },
  obs: Observer,
  horizon: Horizon | null | undefined,
): ClearFn | undefined {
  if (!horizon?.length) return undefined;
  const solar = SOLAR_SYSTEM.find((s) => s.id === target.id);
  const { ra, dec } = target;
  if (!solar && (ra == null || dec == null)) return undefined;
  return (d) => {
    const p = solar ? bodyAltAz(solar.body, d, obs) : fixedAltAz(ra!, dec!, eqjToHorMatrix(d, obs));
    return p.alt >= horizonAltitude(horizon, p.az);
  };
}

export interface CurvePoint {
  t: Date;
  alt: number;
  sunAlt: number;
  /** hidden behind the visitor's own horizon */
  hidden?: boolean;
}

export interface NightCurve {
  points: CurvePoint[];
  start: Date;
  end: Date;
  peak: CurvePoint;
  /** Highest point = meridian transit for fixed objects */
  transit: Date | null;
  /** Continuous stretches in darkness with the object at or above minAlt */
  windows: { from: Date; to: Date }[];
}

/** Sunset−1h → sunrise+1h (or the dark window ±3h in polar cases), sampled every `stepMin`. */
export function nightCurve(
  alt: AltitudeFn,
  window: NightWindow,
  obs: Observer,
  minAlt = 30,
  stepMin = 10,
  clear?: ClearFn,
  o: {
    /** how far down the Sun has to be, degrees: full darkness, or less for the Moon and planets */
    sun?: number;
    /** times the forecast rules out; they only cut the windows */
    cloudy?: ((d: Date) => boolean) | null;
  } = {},
): NightCurve {
  const start = new Date(
    (
      window.sunset ?? new Date(window.darkStart.getTime() - 3 * 3600000)
    ).getTime() - 3600000,
  );
  const end = new Date(
    (
      window.sunrise ?? new Date(window.darkEnd.getTime() + 3 * 3600000)
    ).getTime() + 3600000,
  );
  const points: CurvePoint[] = [];
  for (let t = start.getTime(); t <= end.getTime(); t += stepMin * 60000) {
    const d = new Date(t);
    const a = alt(d);
    points.push({ t: d, alt: a, sunAlt: sunAltitude(d, obs), ...(clear && a > 0 && !clear(d) ? { hidden: true } : {}) });
  }
  let peak = points[0];
  for (const p of points) if (p.alt > peak.alt) peak = p;
  const edge = peak === points[0] || peak === points[points.length - 1];
  const windows: { from: Date; to: Date }[] = [];
  let open: Date | null = null;
  for (const p of points) {
    const ok = p.alt >= minAlt && p.sunAlt <= (o.sun ?? -18) && !p.hidden && !o.cloudy?.(p.t);
    if (ok && !open) open = p.t;
    if (!ok && open) {
      windows.push({ from: open, to: p.t });
      open = null;
    }
  }
  if (open) windows.push({ from: open, to: points[points.length - 1].t });
  return { points, start, end, peak, transit: edge ? null : peak.t, windows };
}

export interface MonthAltitude {
  month: number; // 0–11
  /** Mean altitude (deg, below-horizon counted as 0) during astronomical night on the 15th */
  meanAlt: number;
  /** Hours above minAlt during astronomical night */
  hoursAbove: number;
}

/** Average altitude during astronomical darkness on the 15th of each month of `year`. */
export function bestMonths(
  alt: AltitudeFn,
  obs: Observer,
  tz: string,
  year: number,
  minAlt = 30,
  clear?: ClearFn,
): MonthAltitude[] {
  const out: MonthAltitude[] = [];
  for (let m = 0; m < 12; m++) {
    const noon = zonedToUtc(
      { year, month: m + 1, day: 15, hour: 12, minute: 0 },
      tz,
    );
    const w = nightWindow(noon, obs);
    let sum = 0;
    let n = 0;
    let above = 0;
    const step = 30 * 60000;
    for (let t = w.darkStart.getTime(); t <= w.darkEnd.getTime(); t += step) {
      const d = new Date(t);
      const a = clear && !clear(d) ? 0 : alt(d);
      sum += Math.max(0, a);
      n++;
      if (a >= minAlt) above += 0.5;
    }
    out.push({ month: m, meanAlt: n ? sum / n : 0, hoursAbove: above });
  }
  return out;
}

/** Offsets (deg, in the tangent plane: x east, y north) → RA/Dec (deg), gnomonic. */
export function offsetToRaDec(
  ra0Deg: number,
  dec0Deg: number,
  xDeg: number,
  yDeg: number,
): [number, number] {
  const D = Math.PI / 180;
  const x = xDeg * D;
  const y = yDeg * D;
  const dec0 = dec0Deg * D;
  const rho = Math.hypot(x, y);
  if (rho === 0) return [ra0Deg, dec0Deg];
  const c = Math.atan(rho);
  const dec = Math.asin(
    Math.cos(c) * Math.sin(dec0) + (y * Math.sin(c) * Math.cos(dec0)) / rho,
  );
  const ra =
    ra0Deg * D +
    Math.atan2(
      x * Math.sin(c),
      rho * Math.cos(dec0) * Math.cos(c) - y * Math.sin(dec0) * Math.sin(c),
    );
  return [(((ra / D) % 360) + 360) % 360, dec / D];
}

/** Corners (RA/Dec deg) of a w×h deg frame centred on the target, rotated by position angle (deg, N through E). */
export function frameCorners(
  raDeg: number,
  decDeg: number,
  wDeg: number,
  hDeg: number,
  paDeg: number,
): [number, number][] {
  const p = (paDeg * Math.PI) / 180;
  const corners: [number, number][] = [
    [-wDeg / 2, -hDeg / 2],
    [wDeg / 2, -hDeg / 2],
    [wDeg / 2, hDeg / 2],
    [-wDeg / 2, hDeg / 2],
  ];
  return corners.map(([cx, cy]) => {
    // Rotate the frame: PA measured from north towards east (x is east).
    const x = cx * Math.cos(p) + cy * Math.sin(p);
    const y = -cx * Math.sin(p) + cy * Math.cos(p);
    return offsetToRaDec(raDeg, decDeg, x, y);
  });
}
