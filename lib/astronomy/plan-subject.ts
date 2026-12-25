// One shape for everything the planner can frame: catalogue deep-sky objects, the Moon and planets,
// named stars, constellations and star patterns. Built from the same catalogues the sky view uses.
import { DEEP_SKY, SOLAR_SYSTEM, TYPE_LABEL } from './catalog'
import { NGC_LABEL, NGC_TARGET_TYPE, ngcById, ngcDisplay } from './openngc'
import type { CometLook } from './comet-look'
import type { AsteroidLook, CometPhoto } from './small-body-photos'
import { coordFromId } from './coords'
import type { ScoredTarget } from './scoring'
import { ASTERISMS, CONSTELLATION_FACTS, figureSpan, starFacts, type Poly } from './sky-index'
import type { SolarBodyName, TargetType } from './types'

export type PlanKind = 'dso' | 'solar' | 'star' | 'con' | 'ast'

export interface PlanSubject {
  id: string
  kind: PlanKind
  name: string
  subtitle: string
  /** fixed position, RA hours / Dec degrees (J2000); solar bodies are positioned at the viewing time */
  ra: number | null
  dec: number | null
  /** east–west × north–south extent to frame, degrees (0 for a point) */
  extent: [number, number]
  lines: readonly Poly[]
  body: SolarBodyName | null
  /** magnitude where known */
  mag: number | null
  /** catalogue type for deep-sky objects and planets */
  type: TargetType | null
  /** elongated objects: major and minor axis (degrees) and position angle of the major axis (degrees, N through E) */
  shape?: { maj: number; min: number; pa: number } | null
  /** comets and asteroids: the night this position is for */
  placedFor?: string
  /** comets and asteroids are in no sky survey: draw this instead. `earth`: our distance, AU */
  drawn?: { kind: 'comet'; look: CometLook; photo: CometPhoto | null; earth: number } | { kind: 'asteroid'; look: AsteroidLook | null; earth: number }
  /** extra catalogue facts to list in the planner */
  facts?: [string, string][]
}

/** Build the planner subject for any id the sky view uses (catalogue target, star:, con:, ast:). */
export function planSubject(id: string, targets: readonly ScoredTarget[]): PlanSubject | null {
  const c = coordFromId(id)
  if (c) return { id, kind: 'dso', name: 'Custom point', subtitle: 'Typed coordinates (J2000)', ra: c.ra, dec: c.dec, extent: [0, 0], lines: [], body: null, mag: null, type: null }
  if (id.startsWith('ngc:')) {
    const o = ngcById(id)
    if (!o) return null
    const maj = (o.maj ?? 0) / 60
    const min = (o.min ?? o.maj ?? 0) / 60
    const facts: [string, string][] = []
    if (o.mag != null) facts.push(['Brightness', `mag ${o.mag.toFixed(1)}`])
    if (o.maj) {
      const size = (m: number) => (o.maj! >= 60 ? `${(m / 60).toFixed(1)}°` : `${m.toFixed(1)}′`)
      facts.push(['Size', o.min && o.min !== o.maj ? `${size(o.maj)} × ${size(o.min)}` : size(o.maj)])
    }
    if (o.surfBr != null) facts.push(['Surface brightness', `${o.surfBr.toFixed(1)} mag/arcsec²`])
    const names = [o.name !== ngcDisplay(o) ? o.name : null, ...o.other, ...o.common.slice(1)].filter(Boolean) as string[]
    if (names.length) facts.push(['Also known as', names.slice(0, 4).join(', ')])
    const con = CONSTELLATION_FACTS.get(o.con)?.name ?? o.con
    return {
      id,
      kind: 'dso',
      name: ngcDisplay(o),
      subtitle: `${NGC_LABEL[o.kind]}${con ? ` in ${con}` : ''}${o.common.length ? ` · ${o.name}` : ''}`,
      ra: o.ra,
      dec: o.dec,
      extent: o.pa != null && maj && min ? ellipseBox(maj, min, o.pa) : [maj, min],
      lines: [],
      body: null,
      mag: o.mag,
      type: NGC_TARGET_TYPE[o.kind],
      shape: o.pa != null && maj && min && maj / min > 1.15 ? { maj, min, pa: o.pa } : null,
      facts,
    }
  }
  const [kind, key] = id.includes(':') ? (id.split(':', 2) as [string, string]) : ['', id]
  if (kind === 'star') {
    const f = starFacts(Number(key))
    if (!f) return null
    const con = f.con ? CONSTELLATION_FACTS.get(f.con) : null
    return {
      id,
      kind: 'star',
      name: f.display,
      subtitle: [con ? `Star in ${con.name}` : 'Star', f.properName ? f.bayer : null, `mag ${f.star.mag.toFixed(2)}`].filter(Boolean).join(' · '),
      ra: f.star.ra,
      dec: f.star.dec,
      extent: [0, 0],
      lines: con?.lines ?? [],
      body: null,
      mag: f.star.mag,
      type: null,
    }
  }
  if (kind === 'con') {
    const c = CONSTELLATION_FACTS.get(key)
    if (!c) return null
    const s = figureSpan(c.lines)
    return { id, kind: 'con', name: c.name, subtitle: `Constellation · figure about ${Math.round(s.w)}° × ${Math.round(s.h)}°`, ra: s.ra, dec: s.dec, extent: [s.w * 1.1, s.h * 1.1], lines: c.lines, body: null, mag: null, type: null }
  }
  if (kind === 'ast') {
    const a = ASTERISMS.find((x) => x.id === key)
    if (!a) return null
    const s = figureSpan(a.lines)
    return { id, kind: 'ast', name: a.name, subtitle: `Star pattern · about ${Math.max(1, Math.round(s.w))}° × ${Math.max(1, Math.round(s.h))}°`, ra: s.ra, dec: s.dec, extent: [s.w * 1.15, s.h * 1.15], lines: a.lines, body: null, mag: null, type: null }
  }
  const t = targets.find((x) => x.id === id)
  if (!t) return null
  const solar = SOLAR_SYSTEM.find((s) => s.id === t.id)
  if (solar) return { id, kind: 'solar', name: t.name, subtitle: t.type === 'moon' ? 'Earth’s satellite' : 'Planet', ra: null, dec: null, extent: [0, 0], lines: [], body: solar.body, mag: t.mag, type: t.type }
  const con = t.constellation && (CONSTELLATION_FACTS.get(t.constellation)?.name ?? t.constellation)
  const d = DEEP_SKY.find((x) => x.id === t.id)
  const maj = t.sizeArcmin[0] / 60
  const min = (t.sizeArcmin[1] || t.sizeArcmin[0]) / 60
  const shape = d?.pa != null ? { maj, min, pa: d.pa } : null
  return {
    id,
    kind: 'dso',
    name: t.name,
    subtitle: `${TYPE_LABEL[t.type] ?? 'Object'}${con ? ` in ${con}` : ''}`,
    ra: t.ra ?? null,
    dec: t.dec ?? null,
    extent: shape ? ellipseBox(maj, min, shape.pa) : [maj, min],
    lines: [],
    body: null,
    mag: t.mag,
    type: t.type,
    shape,
    facts: [
      ...(t.magKnown === false ? [] : [['Brightness', `mag ${t.mag.toFixed(1)}`] as [string, string]]),
      ...(t.sizeKnown === false || !maj ? [] : [['Size', maj >= 1 ? `${maj.toFixed(1)}°${min !== maj ? ` × ${min.toFixed(1)}°` : ''}` : `${(maj * 60).toFixed(1)}′${min !== maj ? ` × ${(min * 60).toFixed(1)}′` : ''}`] as [string, string]]),
    ],
  }
}

/** East–west × north–south extent of an ellipse whose major axis lies at position angle pa. */
export function ellipseBox(maj: number, min: number, pa: number): [number, number] {
  const p = (pa * Math.PI) / 180
  // Major axis direction (east, north) = (sin pa, cos pa).
  const w = 2 * Math.hypot((maj / 2) * Math.sin(p), (min / 2) * Math.cos(p))
  const h = 2 * Math.hypot((maj / 2) * Math.cos(p), (min / 2) * Math.sin(p))
  return [w, h]
}
