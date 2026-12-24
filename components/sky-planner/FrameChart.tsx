'use client'
// Our own framing chart, used where survey photos can't help: wide fields (constellations, star
// patterns, camera-lens framing), anywhere the photo surveys don't cover, and the Moon and planets,
// which move against the stars. Catalogue stars to V 6.5, constellation figures, the user's frame
// (rotated), mosaic panels, and Solar System bodies at true apparent size with phase, Saturn's
// rings and Jupiter's moons. North up, east left, as seen facing the sky.
import { useMemo, useState } from 'react'
import { Minus, Plus, RotateCcw } from 'lucide-react'
import type { Panel, SolarView } from '@/lib/astronomy/framing'
import { SATURN_RING_RATIO } from '@/lib/astronomy/framing'
import type { Poly } from '@/lib/astronomy/sky-index'
import { STARS } from '@/lib/astronomy/star-catalog'
import { frameCorners } from '@/lib/astronomy/visibility'
import { useIsPhone } from './use-media'

const D = Math.PI / 180
const W = 800
const H = 600

function tint(bv: number): string {
  if (bv < -0.1) return '#b9ccff'
  if (bv < 0.15) return '#e6ecff'
  if (bv < 0.45) return '#fbf8ef'
  if (bv < 0.8) return '#fff0cf'
  if (bv < 1.4) return '#ffd9a4'
  return '#ffbd86'
}

/** A Moon or planet disk centred on the origin: phase from the bright-limb angle, Saturn's rings. */
function Disk({ body, r }: { body: SolarView; r: number }) {
  // Lit part, built with the bright limb pointing along +x, then turned to its position angle.
  const kf = body.phaseFraction
  const pts: string[] = []
  for (let t = -90; t <= 90; t += 6) pts.push(`${(r * Math.cos(t * D)).toFixed(2)},${(r * Math.sin(t * D)).toFixed(2)}`)
  for (let t = 90; t >= -90; t -= 6) pts.push(`${(-(2 * kf - 1) * r * Math.cos(t * D)).toFixed(2)},${(r * Math.sin(t * D)).toFixed(2)}`)
  const chi = body.brightLimbPa * D
  // On screen, north is up (−y) and east is left (−x).
  const angle = Math.atan2(-Math.cos(chi), -Math.sin(chi)) / D
  const ring = body.ringTilt != null ? { rx: r * SATURN_RING_RATIO, ry: Math.max(0.6, r * SATURN_RING_RATIO * Math.abs(Math.sin(body.ringTilt * D))) } : null
  const sw = Math.max(1, r * 0.35)
  return (
    <>
      {ring && <ellipse rx={ring.rx} ry={ring.ry} fill="none" stroke="#d8c9a0" strokeWidth={sw} opacity="0.8" />}
      <circle r={r} fill="#2a2d36" />
      <polygon points={pts.join(' ')} fill={body.body === 'Mars' ? '#e2a27a' : body.body === 'Moon' ? '#e9e6dc' : '#f1e6c8'} transform={`rotate(${angle})`} />
      {ring && (
        // The near half of the rings passes in front of the globe: south of it when we see the rings'
        // north face (positive tilt), north of it otherwise.
        <path d={`M ${-ring.rx} 0 A ${ring.rx} ${ring.ry} 0 0 ${(body.ringTilt ?? 0) >= 0 ? 0 : 1} ${ring.rx} 0`} fill="none" stroke="#d8c9a0" strokeWidth={sw} opacity="0.9" />
      )}
    </>
  )
}

export type Orientation = 'sky' | 'mirror' | 'inverted'
const orientTransform = (o: Orientation) => (o === 'mirror' ? `translate(${W} 0) scale(-1 1)` : o === 'inverted' ? `rotate(180 ${W / 2} ${H / 2})` : undefined)
/** Keep text readable inside the flipped group: undo the flip around the text's own point. */
const upright = (o: Orientation, x: number, y: number) => (o === 'mirror' ? `translate(${2 * x} 0) scale(-1 1)` : o === 'inverted' ? `rotate(180 ${x} ${y})` : undefined)

export interface ChartFrame {
  w: number
  h: number
  circular: boolean
}

export function FrameChart({
  ra,
  dec,
  name,
  frame,
  pa,
  extent,
  lines,
  panels,
  body,
  frameLabel,
  shape,
  orient = 'sky',
}: {
  /** centre, RA hours / Dec degrees (J2000) */
  ra: number
  dec: number
  name: string
  frame: ChartFrame | null
  pa: number
  /** object size to outline, degrees (w × h), or null */
  extent: [number, number] | null
  lines?: readonly Poly[]
  panels?: Panel[]
  body?: SolarView | null
  frameLabel: string
  /** real ellipse of an elongated object, degrees and PA (N through E) */
  shape?: { maj: number; min: number; pa: number } | null
  /** sky: as seen by eye; mirror: through a star diagonal (east and west swapped); inverted: rotated 180°, as in a Newtonian or a straight-through finder */
  orient?: Orientation
}) {
  const baseField = useMemo(() => {
    const f = frame ? Math.hypot(frame.w, frame.h) * 1.35 : 0
    const e = extent ? Math.max(...extent) * 1.5 : 0
    // A mosaic: fit the farthest panel corner from the centre.
    let p = 0
    if (panels && panels.length > 1) {
      const a0 = ra * 15 * D
      const d0 = dec * D
      for (const q of panels)
        for (const [r, d] of q.corners) {
          const c = Math.sin(d0) * Math.sin(d * D) + Math.cos(d0) * Math.cos(d * D) * Math.cos(r * D - a0)
          p = Math.max(p, (Math.acos(Math.min(1, c)) / D) * 2.3)
        }
    }
    return Math.min(150, Math.max(0.3, f, e, p))
  }, [frame, extent, panels, ra, dec])
  const [zoom, setZoom] = useState(1)
  // The drawing shrinks to under half size on a phone: enlarge text, stars and lines to make up for it.
  const u = useIsPhone() ? 2.2 : 1
  const field = Math.min(150, Math.max(0.05, baseField / zoom))

  const draw = useMemo(() => {
    const a0 = ra * 15 * D
    const d0 = dec * D
    const sd0 = Math.sin(d0)
    const cd0 = Math.cos(d0)
    const k = W / 2 / Math.tan((field / 2) * D)
    const proj = (raH: number, d: number): [number, number] | null => {
      const a = raH * 15 * D
      const dd = d * D
      const cosc = sd0 * Math.sin(dd) + cd0 * Math.cos(dd) * Math.cos(a - a0)
      if (cosc < 0.12) return null
      const x = (Math.cos(dd) * Math.sin(a - a0)) / cosc
      const y = (cd0 * Math.sin(dd) - sd0 * Math.cos(dd) * Math.cos(a - a0)) / cosc
      return [W / 2 - x * k, H / 2 - y * k]
    }
    const inView = (p: [number, number] | null, m = 20): p is [number, number] => !!p && p[0] > -m && p[0] < W + m && p[1] > -m && p[1] < H + m
    const lim = field > 60 ? 5 : field > 20 ? 6 : 6.5
    const stars: { x: number; y: number; r: number; c: string }[] = []
    for (const s of STARS) {
      if (s.mag > lim) break
      const p = proj(s.ra, s.dec)
      if (!inView(p)) continue
      stars.push({ x: p[0], y: p[1], r: Math.max(0.7, (lim + 1.3 - s.mag) * (field > 60 ? 0.75 : 0.85)), c: tint(s.bv) })
    }
    const path = (pts: readonly (readonly [number, number])[], closed: boolean, raIsDeg: boolean) => {
      let d = ''
      let prev = false
      for (const [r, dd] of pts) {
        const p = proj(raIsDeg ? r / 15 : r, dd)
        if (p) d += `${prev ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`
        prev = !!p
      }
      return d && closed ? `${d}Z` : d
    }
    const figure = (lines ?? []).map((l) => path(l, false, false)).filter(Boolean)
    const deg = (x: number) => x * k * (Math.PI / 180) // small-angle px per degree at the centre
    let frameEl: { kind: 'rect'; d: string } | { kind: 'circle'; r: number } | null = null
    if (frame) {
      if (frame.circular) frameEl = { kind: 'circle', r: Math.tan((frame.w / 2) * D) * k }
      else frameEl = { kind: 'rect', d: path([...frameCorners(ra * 15, dec, frame.w, frame.h, pa), frameCorners(ra * 15, dec, frame.w, frame.h, pa)[0]], true, true) }
    }
    const panelEls = (panels && panels.length > 1 ? panels : []).map((p, i) => {
      const c = proj(p.ra / 15, p.dec)
      return { d: path([...p.corners, p.corners[0]], true, true), label: c ? { x: c[0], y: c[1], n: i + 1 } : null }
    })
    return { stars, figure, frameEl, panelEls, pxPerDeg: deg(1), k }
  }, [ra, dec, field, lines, frame, pa, panels])

  // Solar System body at true size, with phase, rings and moons.
  const bodyEl = useMemo(() => {
    if (!body) return null
    const pxPerArcsec = draw.pxPerDeg / 3600
    const r = (body.diameterArcsec / 2) * pxPerArcsec
    const moons = body.moons.map((m) => ({ ...m, x: W / 2 - m.dx * pxPerArcsec, y: H / 2 - m.dy * pxPerArcsec }))
    // How far the moons reach from the disk: their names only fit once zoomed in.
    const spread = Math.max(0, ...moons.filter((m) => !m.hidden).map((m) => Math.hypot(m.x - W / 2, m.y - H / 2)))
    return { r: Math.max(r, 2.2), spread, moons, tiny: r < 2.2, small: r < 14 && body.body !== 'Moon' }
  }, [body, draw.pxPerDeg])

  const ext = shape
    ? { rx: Math.tan((shape.maj / 2) * D) * draw.k, ry: Math.tan((shape.min / 2) * D) * draw.k, rot: Math.atan2(-Math.cos(shape.pa * D), -Math.sin(shape.pa * D)) / D }
    : extent && !body
      ? { rx: Math.tan((extent[0] / 2) * D) * draw.k, ry: Math.tan((extent[1] / 2) * D) * draw.k, rot: 0 }
      : null

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[var(--sp-border)] bg-[#060913]">
      <svg viewBox={`0 0 ${W} ${H}`} className="block size-full" role="img" aria-label={`Framing chart for ${name}: ${frameLabel}`}>
        <defs>
          <radialGradient id="sp-fc-bg" cx="50%" cy="45%" r="75%">
            <stop offset="0" stopColor="#0e1830" />
            <stop offset="1" stopColor="#050811" />
          </radialGradient>
        </defs>
        <rect width={W} height={H} fill="url(#sp-fc-bg)" />
        <g transform={orientTransform(orient)}>
        <g stroke="rgba(120,160,240,0.5)" strokeWidth={1.3 * u} fill="none" strokeLinecap="round" strokeLinejoin="round">
          {draw.figure.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        {draw.stars.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r * (u > 1 ? 1.6 : 1)} fill={s.c} />
        ))}
        {ext && ext.rx > 3 && <ellipse cx={W / 2} cy={H / 2} rx={ext.rx} ry={ext.ry} transform={`rotate(${ext.rot} ${W / 2} ${H / 2})`} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth={u} strokeDasharray={`${4 * u} ${4 * u}`} />}
        {bodyEl && (
          <g>
            {bodyEl.moons.map((m) =>
              m.hidden ? null : (
                <g key={m.name}>
                  <circle cx={m.x} cy={m.y} r={2 * (u > 1 ? 1.6 : 1)} fill="#e8e2d0" />
                  {bodyEl.spread > 90 * u && (
                    <text x={m.x} y={m.y - 6 * u} transform={upright(orient, m.x, m.y - 6 * u)} textAnchor="middle" fontSize={11 * u} fill="rgba(220,228,245,0.8)" fontFamily="system-ui, sans-serif">
                      {m.name}
                      {m.transit ? ' (in front)' : ''}
                    </text>
                  )}
                </g>
              ),
            )}
            <g transform={`translate(${W / 2} ${H / 2})`}>
              <Disk body={body!} r={bodyEl.r} />
            </g>
          </g>
        )}
        <g fill="none" stroke="rgba(140,170,255,0.55)" strokeWidth={1.2 * u} strokeDasharray={`${5 * u} ${4 * u}`}>
          {draw.panelEls.map((p, i) => (
            <path key={i} d={p.d} />
          ))}
        </g>
        {draw.panelEls.map((p) =>
          p.label ? (
            <text key={p.label.n} x={p.label.x} y={p.label.y + 4 * u} transform={upright(orient, p.label.x, p.label.y)} textAnchor="middle" fontSize={12 * u} fill="rgba(170,195,255,0.75)" fontFamily="var(--font-mono, monospace)">
              {p.label.n}
            </text>
          ) : null,
        )}
        {!draw.panelEls.length && draw.frameEl?.kind === 'rect' && <path d={draw.frameEl.d} fill="none" stroke="#4f86f7" strokeWidth={2.2 * (u > 1 ? 1.8 : 1)} />}
        {draw.frameEl?.kind === 'circle' && <circle cx={W / 2} cy={H / 2} r={draw.frameEl.r} fill="none" stroke="#4f86f7" strokeWidth={2.2 * (u > 1 ? 1.8 : 1)} />}
        </g>
        {body && bodyEl?.small && (
          <g transform={`translate(${W - 14 - 156 * (u > 1 ? 1.5 : 1)} ${H - 14 - 156 * (u > 1 ? 1.5 : 1)}) scale(${u > 1 ? 1.5 : 1})`}>
            <rect width="156" height="156" rx="10" fill="rgba(6,9,19,0.85)" stroke="rgba(120,150,220,0.35)" />
            <g transform={`translate(78 74) ${orient === 'mirror' ? 'scale(-1 1)' : orient === 'inverted' ? 'rotate(180)' : ''}`}>
              <Disk body={body} r={body.ringTilt != null ? 26 : 44} />
            </g>
            <text x="78" y="148" textAnchor="middle" fontSize={u > 1 ? 16 : 11} fill="rgba(190,205,240,0.8)" fontFamily="system-ui, sans-serif">
              {u > 1 ? 'Enlarged' : 'Disk enlarged'} · {body.diameterArcsec.toFixed(1)}″
            </text>
          </g>
        )}
        <g fill="rgba(150,170,210,0.65)" fontSize={12 * u} fontFamily="var(--font-mono, monospace)">
          <text x={W / 2} y={orient === 'inverted' ? H - 8 : 6 + 12 * u} textAnchor="middle">N</text>
          <text x={orient === 'sky' ? 10 : W - 10} y={H / 2 + 4} textAnchor={orient === 'sky' ? 'start' : 'end'}>E</text>
        </g>
      </svg>
      <span className="pointer-events-none absolute top-2 left-2 max-w-[calc(100%-64px)] rounded-md sm:max-w-[70%] sm:truncate bg-black/55 px-2 py-1 text-[11px] text-[#cfe0ff] backdrop-blur-sm">{frameLabel}</span>
      <div className="absolute top-2 right-2 flex flex-col gap-1">
        <button type="button" className="sp-btn sp-btn-icon backdrop-blur-md" aria-label="Zoom in" title="Zoom in" onClick={() => setZoom((z) => Math.min(z * 1.6, baseField / 0.05))}>
          <Plus className="size-3.5" aria-hidden />
        </button>
        <button type="button" className="sp-btn sp-btn-icon backdrop-blur-md" aria-label="Zoom out" title="Zoom out" onClick={() => setZoom((z) => Math.max(z / 1.6, baseField / 150))}>
          <Minus className="size-3.5" aria-hidden />
        </button>
        <button type="button" className="sp-btn sp-btn-icon backdrop-blur-md" aria-label="Reset zoom" title="Reset zoom" onClick={() => setZoom(1)}>
          <RotateCcw className="size-3.5" aria-hidden />
        </button>
      </div>
      <span className="pointer-events-none absolute bottom-2 left-2 text-[10.5px] max-sm:max-w-[64%] text-[rgba(180,195,230,0.7)]">
        {field >= 1 ? `${field.toFixed(field < 10 ? 1 : 0)}°` : `${(field * 60).toFixed(0)}′`} across · stars to mag {field > 60 ? 5 : field > 20 ? 6 : 6.5}
        {bodyEl?.tiny ? ` · ${name} enlarged to stay visible` : ''}
      </span>
    </div>
  )
}
