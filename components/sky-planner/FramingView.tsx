'use client'
// The planner's one framing view. Drag to look around the whole sky, zoom from the full globe down to
// a planet's disk, and come back to the target with one tap. Two backgrounds share it: survey photos
// (Aladin Lite, loading sharper tiles as you zoom) and our own star chart, which also takes over when
// the photos can't load. On top, always lined up: the user's frame or mosaic, the Moon and planets as
// NASA photos at true size with phase, rings and moons, and the names of what is around.
// This component owns the gestures and the camera; Aladin only paints what it is told to.
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react'
import { Expand, Grid2x2, Loader2, Minus, Plus, RotateCw, Scan, Shrink, Tag, Undo2, type LucideIcon } from 'lucide-react'
import { DEEP_SKY } from '@/lib/astronomy/catalog'
import { BODY_PHOTO, RING_PHOTO_HD } from '@/lib/astronomy/body-photos'
import { BODY_RADIUS_KM, fmtAngle, SATURN_RING_RATIO, type Panel, type SolarView } from '@/lib/astronomy/framing'
import { cutoutField, ObjectPhotos } from '@/lib/astronomy/object-photo'
import { loadedNgcTargets } from '@/lib/astronomy/openngc'
import type { PlanSubject } from '@/lib/astronomy/plan-subject'
import { tailHidden, type CometLook } from '@/lib/astronomy/comet-look'
import { arcsec, takenOn } from '@/lib/astronomy/small-body-photos'
import type { TargetType } from '@/lib/astronomy/types'
import type { Poly } from '@/lib/astronomy/sky-index'
import { CONSTELLATIONS, STARS } from '@/lib/astronomy/star-catalog'
import { frameCorners } from '@/lib/astronomy/visibility'
import { faintStars, FAINT_LIMIT, FAINT_SPAN, patchesFor } from '@/lib/sky-planner/faint-stars'
import { loadAladin, SURVEYS, type AladinInstance, type SurveyKey } from '@/lib/sky-planner/aladin'
import { aladinZoom, fieldAcross, fitSpan, holdUnder, maxSpan, outline, projector, ring, turn, vecOf, type Projector, type SkyCamera, type Vec } from '@/lib/sky-planner/sky-camera'
import { BodyDisk } from './BodyDisk'
import { useIsPhone } from './use-media'
import { inText } from '@/lib/astronomy/time'

const D = Math.PI / 180

/** sky: as seen by eye; mirror: through a star diagonal (east and west swapped); inverted: turned 180°, as in a Newtonian */
export type Orientation = 'sky' | 'mirror' | 'inverted'
export type Shot = 'frame' | 'close'

export interface FramingHandle {
  show(shot: Shot): void
}

export interface NearbyBody {
  id: string
  name: string
  /** degrees */
  ra: number
  dec: number
}

interface Label {
  id: string | null
  name: string
  x: number
  y: number
}
interface Hud {
  centre: string
  field: string
  away: boolean
  tiny: boolean
  small: boolean
  /** how many times wider than the view the frame is, once the view is well inside it */
  inside: number | null
  hd: boolean
  photoFade: number
}

/** Jupiter's large moons: radius, km (IAU). */
const MOON_KM: Record<string, number> = { Io: 1821.6, Europa: 1560.8, Ganymede: 2631.2, Callisto: 2410.3 }

let starVecs: Vec[] | null = null
let conVecs: { id: string; name: string; label: Vec; lines: Vec[][] }[] | null = null
const dsoVecs = new WeakMap<object, Vec>()
const dsoVec = (o: { ra: number; dec: number }) => {
  let v = dsoVecs.get(o)
  if (!v) dsoVecs.set(o, (v = vecOf(o.ra * 15, o.dec)))
  return v
}

function tint(bv: number): string {
  if (bv < -0.1) return '#b9ccff'
  if (bv < 0.15) return '#e6ecff'
  if (bv < 0.45) return '#fbf8ef'
  if (bv < 0.8) return '#fff0cf'
  if (bv < 1.4) return '#ffd9a4'
  return '#ffbd86'
}

const two = (n: number) => String(n).padStart(2, '0')
function centreText(ra: number, dec: number): string {
  const s = Math.round((ra / 15) * 3600) % 86400
  const d = Math.round(Math.abs(dec) * 60)
  return `RA ${two(Math.floor(s / 3600))}h ${two(Math.floor((s % 3600) / 60))}m ${two(s % 60)}s · Dec ${dec < 0 ? '−' : '+'}${two(Math.floor(d / 60))}° ${two(d % 60)}′`
}

const GRID_STEPS = [30, 15, 10, 5, 2, 1, 0.5, 1 / 6, 1 / 12, 1 / 30, 1 / 60]
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function FramingView({
  ref,
  raDeg,
  decDeg,
  name,
  extent,
  shape,
  type,
  mag,
  drawn,
  lines,
  frame,
  frameLabel,
  pa,
  panels,
  body,
  others,
  background,
  survey,
  orient = 'sky',
  opening = 'frame',
  onPick,
}: {
  ref?: Ref<FramingHandle>
  raDeg: number
  decDeg: number
  name: string
  /** east–west × north–south size of the target, degrees; 0 for a point */
  extent: [number, number]
  /** real ellipse of an elongated object, degrees and PA (N through E) */
  shape?: { maj: number; min: number; pa: number } | null
  /** catalogue type, for the symbol on the star chart */
  type?: TargetType | null
  /** magnitude where known: very bright small things need another survey */
  mag?: number | null
  /** a comet or asteroid, which no survey has a photo of */
  drawn?: PlanSubject['drawn'] | null
  lines?: readonly Poly[]
  frame: { w: number; h: number; circular: boolean }
  frameLabel: string
  pa: number
  panels?: Panel[]
  body?: SolarView | null
  /** where the Moon and planets are, to name them while looking around */
  others: readonly NearbyBody[]
  background: 'photo' | 'chart'
  survey: SurveyKey
  orient?: Orientation
  opening?: Shot
  /** frame something else that was tapped */
  onPick?: (id: string) => void
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const under = useRef<HTMLCanvasElement>(null)
  const over = useRef<HTMLCanvasElement>(null)
  const disk = useRef<SVGGElement>(null)
  const aladin = useRef<AladinInstance | null>(null)
  const cam = useRef<SkyCamera | null>(null)
  const size = useRef({ w: 0, h: 0 })
  const labels = useRef<Label[]>([])
  const shot = useRef<Shot>(opening)
  const raf = useRef(0)
  const flight = useRef(0)
  const paint = useRef<() => void>(() => {})
  const pictures = useRef<ObjectPhotos | null>(null)

  const phone = useIsPhone()
  const [load, setLoad] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [names, setNames] = useState(true)
  const [grid, setGrid] = useState(false)
  const [full, setFull] = useState(false)
  const [hdReady, setHdReady] = useState(false)
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(null)
  const [hud, setHud] = useState<Hud | null>(null)

  const photo = background === 'photo' && load !== 'error'
  const big = Math.max(...extent)
  const comet = drawn?.kind === 'comet' ? drawn.look : null
  const [pic, setPic] = useState<{ src: string; img: HTMLImageElement } | null>(null)
  const picImg = pic && pic.src === (drawn?.kind === 'comet' ? drawn.photo?.src : drawn?.look?.src) ? pic.img : null
  /** how far the drawing reaches from the middle, degrees */
  const reach = comet ? Math.max(comet.coma / 2, comet.tail) : big / 2
  const mosaic = !!panels && panels.length > 1

  const corners = useMemo<[number, number][]>(
    () => (frame.circular ? ring(raDeg, decDeg, frame.w / 2) : outline(frameCorners(raDeg, decDeg, frame.w, frame.h, pa))),
    [raDeg, decDeg, frame.w, frame.h, frame.circular, pa],
  )
  const targetRing = useMemo<[number, number][] | null>(() => {
    if (body || lines?.length || big <= 0) return null
    if (!shape) return ring(raDeg, decDeg, big / 2)
    const t0 = shape.pa * D
    return Array.from({ length: 72 }, (_, i) => {
      const t = (i / 72) * 2 * Math.PI
      const u = (shape.maj / 2) * Math.cos(t)
      const v = (shape.min / 2) * Math.sin(t)
      const c = Math.cos(decDeg * D)
      return [raDeg + (u * Math.sin(t0) + v * Math.cos(t0)) / Math.max(0.02, c), decDeg + u * Math.cos(t0) - v * Math.sin(t0)] as [number, number]
    })
  }, [body, lines, big, shape, raDeg, decDeg])

  /** Closest zoom: a planet fills the view; the Moon goes on to its craters; stars to the sharpest survey pixels. */
  const minSpan = body ? (body.body === 'Moon' ? 0.14 : (body.diameterArcsec / 3600) * 1.15) : 0.03

  const spanFor = useCallback(
    (s: Shot) => {
      const { w, h } = size.current
      if (!w) return 1
      const lo = (x: number) => Math.min(maxSpan(w, h), Math.max(minSpan, x))
      if (s === 'close') {
        const r = reach > 0 ? reach : Math.min(frame.w, frame.h) / 8
        return lo(fitSpan(raDeg, decDeg, ring(raDeg, decDeg, r, 24), w, h, photo, 0.3))
      }
      const pts: [number, number][] = mosaic ? panels!.flatMap((p) => p.corners) : [...corners]
      // Something bigger than the frame: show it with the frame inside.
      if (big > 0) pts.push(...ring(raDeg, decDeg, big / 2, 24))
      return lo(fitSpan(raDeg, decDeg, pts, w, h, photo, 0.2))
    },
    [big, corners, decDeg, frame.h, frame.w, minSpan, mosaic, panels, photo, raDeg, reach],
  )

  const redraw = useCallback(() => {
    if (!raf.current)
      raf.current = requestAnimationFrame(() => {
        raf.current = 0
        paint.current()
      })
  }, [])

  const flyTo = useCallback(
    (to: SkyCamera, ms = 420) => {
      cancelAnimationFrame(flight.current)
      const from = cam.current
      if (!from || calm()) {
        cam.current = to
        redraw()
        return
      }
      const t0 = performance.now()
      const dRa = turn(from.ra, to.ra)
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - t0) / ms))
        const e = 1 - (1 - t) ** 3
        cam.current = { ra: from.ra + dRa * e, dec: from.dec + (to.dec - from.dec) * e, span: from.span * (to.span / from.span) ** e }
        paint.current()
        if (t < 1) flight.current = requestAnimationFrame(step)
      }
      flight.current = requestAnimationFrame(step)
    },
    [redraw],
  )

  const show = useCallback(
    (s: Shot) => {
      shot.current = s
      flyTo({ ra: raDeg, dec: decDeg, span: spanFor(s) })
    },
    [decDeg, flyTo, raDeg, spanFor],
  )
  useImperativeHandle(ref, () => ({ show }), [show])

  const zoomBy = useCallback(
    (f: number, at?: { x: number; y: number }, smooth = false) => {
      const c = cam.current
      const { w, h } = size.current
      if (!c || !w) return
      const span = Math.min(maxSpan(w, h), Math.max(minSpan, c.span / f))
      let next: SkyCamera = { ...c, span }
      // Keep what is under the pointer where it is.
      const p = at && projector(c, w, h, photo).sky(at.x, at.y)
      if (at && p) next = holdUnder(next, p, at.x, at.y, w, h, photo)
      if (smooth) flyTo(next, 200)
      else {
        cancelAnimationFrame(flight.current)
        cam.current = next
        redraw()
      }
    },
    [flyTo, minSpan, photo, redraw],
  )

  // ── Painting ───────────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    paint.current = () => {
      const c = cam.current
      const { w, h } = size.current
      const u = under.current
      const o = over.current
      if (!c || !w || !u || !o) return
      const P = projector(c, w, h, photo)
      const fx = orient === 'sky' ? 1 : -1
      const fy = orient === 'inverted' ? -1 : 1
      /** Final pixel, with the view turned the way the eyepiece shows it. */
      const put = (q: [number, number] | null): [number, number] | null => q && [fx > 0 ? q[0] : w - q[0], fy > 0 ? q[1] : h - q[1]]
      const inside = (q: [number, number] | null, m = 12): q is [number, number] => !!q && q[0] > -m && q[0] < w + m && q[1] > -m && q[1] < h + m
      const g = u.getContext('2d')!
      const t = o.getContext('2d')!
      const dpr = u.width / w
      for (const x of [g, t]) {
        x.setTransform(dpr, 0, 0, dpr, 0, 0)
        x.clearRect(0, 0, w, h)
        x.lineJoin = 'round'
        x.lineCap = 'round'
      }

      const target = put(P.at(raDeg, decDeg))
      const rBody = body ? (body.diameterArcsec / 7200) * D * P.k : 0
      if (photo && aladin.current) {
        aladin.current.gotoRaDec(((c.ra % 360) + 360) % 360, c.dec)
        aladin.current.setZoomFactor(aladinZoom(c.span))
        // Aladin paints grey around the globe: cut its picture to the globe's edge.
        const sky = host.current?.querySelector<HTMLElement>('.aladin-imageCanvas')
        if (sky) sky.style.clipPath = P.k < Math.hypot(w, h) / 2 ? `circle(${P.k}px)` : ''
      }

      const field = fieldAcross(P)
      /** drawn on the chart as a glow, which needs an outline to show its size */
      const glows = !type || !['open-cluster', 'globular', 'planetary', 'dark-nebula', 'double-star'].includes(type)
      let pictured = false
      if (!photo) {
        const bg = g.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.max(w, h) * 0.75)
        bg.addColorStop(0, '#0e1830')
        bg.addColorStop(1, '#050811')
        g.fillStyle = bg
        g.fillRect(0, 0, w, h)
        if (P.m < 0.3 && field == null) {
          g.strokeStyle = 'rgba(120,150,220,0.25)'
          g.beginPath()
          g.arc(w / 2, h / 2, P.k, 0, 2 * Math.PI)
          g.stroke()
        }
        // The target itself: its survey picture once it is big enough, under the symbol for its kind.
        // (Double stars stay star dots: the surveys only show them as one burned-out blot.)
        if (target && !body && big > 0 && !lines?.length && type !== 'double-star' && big * D * P.k > 12 && inside(target, big * D * P.k)) {
          pictures.current ??= new ObjectPhotos(() => paint.current())
          const pic = pictures.current.get(`${raDeg},${decDeg}`, raDeg / 15, decDeg, big, type ?? null, mag)
          if (pic) {
            const half = (cutoutField(big) / 2) * D * P.k
            const up = P.at(raDeg, Math.min(90, decDeg + Math.min(0.2, c.span / 20)))
            const mid = P.at(raDeg, decDeg)
            g.save()
            g.globalCompositeOperation = 'lighter'
            g.translate(target[0], target[1])
            g.scale(fx, fy)
            if (up && mid) g.rotate(Math.atan2(up[0] - mid[0], mid[1] - up[1]))
            g.drawImage(pic, -half, -half, half * 2, half * 2)
            g.restore()
            pictured = true
          }
        }
        if (target && !body && !drawn && !lines?.length && !(pictured && glows)) drawSymbol(g, target, (d) => (d / 2) * D * P.k, type ?? null, shape ?? { maj: extent[0], min: extent[1], pa: 90 }, fx * fy, pictured)
        const lim = starLimit(c.span)
        // Dots grow with brightness against the faintest star on show, up to a size that stays a dot.
        const dot = (mag: number) => Math.min(6.5, Math.max(0.6, (lim + 1 - mag) * (c.span > 60 ? 0.5 : c.span > FAINT_SPAN ? 0.62 : 0.72)))
        if (c.span <= FAINT_SPAN)
          for (const patch of faintStars(patchesFor(c, w, h), redraw))
            for (const s of patch) {
              if (s.mag > lim) break
              const q = put(P.px(s.v))
              if (!inside(q)) continue
              g.fillStyle = tint(s.bv)
              g.beginPath()
              g.arc(q[0], q[1], dot(s.mag), 0, 2 * Math.PI)
              g.fill()
            }
        starVecs ??= STARS.map((s) => vecOf(s.ra * 15, s.dec))
        for (let i = 0; i < STARS.length; i++) {
          const s = STARS[i]
          if (s.mag > lim) break
          const q = put(P.px(starVecs[i]))
          if (!inside(q)) continue
          g.fillStyle = tint(s.bv)
          g.beginPath()
          g.arc(q[0], q[1], dot(s.mag), 0, 2 * Math.PI)
          g.fill()
        }
      }

      const trace = (pts: readonly [number, number][], close = true) => {
        t.beginPath()
        let pen = false
        const all = close ? [...pts, pts[0]] : pts
        for (const [r, d] of all) {
          const q = put(P.at(r, d))
          if (q) {
            if (pen) t.lineTo(q[0], q[1])
            else t.moveTo(q[0], q[1])
          }
          pen = !!q
        }
      }
      const boxes: [number, number, number, number][] = []
      const found: Label[] = []
      const write = (text: string, x: number, y: number, color: string, px: number, id: string | null, force = false, weight = 400) => {
        t.font = `${weight} ${px}px system-ui, sans-serif`
        const tw = t.measureText(text).width
        const b: [number, number, number, number] = [x - tw / 2 - 3, y - px, x + tw / 2 + 3, y + 4]
        if (!force && (b[0] < 2 || b[2] > w - 2 || b[1] < 2 || b[3] > h - 2 || boxes.some((k) => b[0] < k[2] && b[2] > k[0] && b[1] < k[3] && b[3] > k[1]))) return false
        boxes.push(b)
        t.textAlign = 'center'
        t.lineWidth = 3
        t.strokeStyle = 'rgba(4,7,16,0.85)'
        t.strokeText(text, x, y)
        t.fillStyle = color
        t.fillText(text, x, y)
        if (id) found.push({ id, name: text, x, y: y - px / 2 })
        return true
      }

      if (grid) drawGrid(t, P, c, put, w, h)

      // Constellation figures while a good part of the sky is in view.
      if (names && c.span > 12) {
        conVecs ??= CONSTELLATIONS.map((k) => ({ id: k.id, name: k.name, label: vecOf(k.label[0] * 15, k.label[1]), lines: k.lines.map((l) => l.map(([r, d]) => vecOf(r * 15, d))) }))
        t.strokeStyle = 'rgba(120,160,240,0.32)'
        t.lineWidth = 1
        t.beginPath()
        for (const k of conVecs)
          for (const l of k.lines) {
            let pen = false
            for (const v of l) {
              const q = put(P.px(v))
              if (q) {
                if (pen) t.lineTo(q[0], q[1])
                else t.moveTo(q[0], q[1])
              }
              pen = !!q
            }
          }
        t.stroke()
      }
      if (lines?.length) {
        t.strokeStyle = 'rgba(130,170,250,0.75)'
        t.lineWidth = 1.5
        for (const l of lines) {
          trace(l.map(([r, d]) => [r * 15, d] as [number, number]), false)
          t.stroke()
        }
      }

      // The frame, or the mosaic's panels.
      const extentPx = big * D * P.k
      if (targetRing && extentPx > 6 && (photo || glows)) {
        // A dark edge under the line keeps it visible in front of crowded stars.
        t.strokeStyle = 'rgba(4,7,16,0.6)'
        t.lineWidth = 4
        trace(targetRing)
        t.stroke()
        t.strokeStyle = 'rgba(255,255,255,0.8)'
        t.lineWidth = 1.5
        t.stroke()
      }
      // Too small for a ring: point it out among the stars of the photo.
      let enlarged = false
      if (target && drawn && inside(target, reach * D * P.k + 60)) {
        const step = Math.min(0.02, c.span / 50)
        const up = decDeg < 0 ? 1 : -1
        const along = (q: [number, number] | null, by: number): [number, number] => (q ? [(q[0] - target[0]) / by, (q[1] - target[1]) / by] : [0, 0])
        const sky = { n: along(put(P.at(raDeg, decDeg + up * step)), up * step), e: along(put(P.at(raDeg + step / Math.cos(decDeg * D), decDeg)), step) }
        if (drawn.kind === 'comet') {
          const p = drawn.photo
          const turn = p && p.tailPa != null && !tailHidden(drawn.look) ? drawn.look.tailPa - p.tailPa : 0
          enlarged = drawComet(t, target, drawn.look, drawn.look.path.map(([r, d]) => put(P.at(r, d))), D * P.k, picImg && p ? { img: picImg, wide: (p.wide * p.earth) / drawn.earth, turn } : null, sky)
        } else {
          const a = drawn.look
          enlarged = drawAsteroid(t, target, a ? (arcsec(a.km, drawn.earth) / 7200) * D * P.k : 0, picImg && a ? { img: picImg, ratio: a.wide / a.km } : null, sky)
        }
      }
      if (photo && target && !body && !drawn && !lines?.length && extentPx < 14) drawSymbol(t, target, () => 7, null, { maj: 1, min: 1, pa: 0 }, 1, true)
      if (mosaic) {
        panels!.forEach((p, i) => {
          t.strokeStyle = 'rgba(150,182,255,0.9)'
          t.lineWidth = 1.5
          trace(outline(p.corners))
          t.stroke()
          const q = put(P.at(p.ra, p.dec))
          if (q && frame.w * D * P.k > 26) write(String(i + 1), q[0], q[1] + 4, 'rgba(180,203,255,0.85)', 11, null, true)
        })
      } else {
        t.strokeStyle = 'rgba(4,7,16,0.55)'
        t.lineWidth = 4
        trace(corners)
        t.stroke()
        t.strokeStyle = '#5b90ff'
        t.lineWidth = 2
        t.stroke()
      }

      // The Moon or planet itself: an SVG disk in between the two canvases, moved, not re-rendered.
      const minR = c.span > 8 ? 3.5 : 2.2
      const r = Math.max(rBody, minR)
      if (disk.current) {
        const north = body ? P.at(raDeg, Math.min(90, decDeg + Math.min(0.2, c.span / 20))) : null
        const mid = P.at(raDeg, decDeg)
        const near = target && inside(target, r * SATURN_RING_RATIO)
        disk.current.style.display = body && near ? '' : 'none'
        if (body && near && mid) {
          const a = north ? Math.atan2(north[0] - mid[0], mid[1] - north[1]) / D : 0
          disk.current.setAttribute('transform', `translate(${target[0]} ${target[1]}) scale(${fx} ${fy}) rotate(${a}) scale(${r / 100})`)
        }
      }
      if (body && target) {
        const s = (D / 3600) * P.k
        const reach = Math.max(0, ...body.moons.filter((m) => !m.hidden).map((m) => Math.hypot(m.dx, m.dy) * s))
        for (const m of body.moons) {
          if (m.hidden) continue
          const x = target[0] - fx * m.dx * s
          const y = target[1] - fy * m.dy * s
          if (!inside([x, y])) continue
          t.fillStyle = '#e8e2d0'
          t.beginPath()
          t.arc(x, y, Math.max(1.5, (rBody * (MOON_KM[m.name] ?? 2000)) / BODY_RADIUS_KM.Jupiter), 0, 2 * Math.PI)
          t.fill()
          if (reach > 60) write(m.transit ? `${m.name} (in front)` : m.name, x, y - 8, 'rgba(225,232,248,0.9)', 11, null)
        }
      }

      if (target && inside(target, 0) && !(body && rBody > 40)) {
        const half = drawn ? comet ? Math.max(16, (comet.coma / 2) * D * P.k + 3) : 24 : body ? r * (body.ringTilt != null ? SATURN_RING_RATIO : 1) : (shape ? Math.max(Math.abs(Math.cos(shape.pa * D) * shape.maj), shape.min) / 2 : extent[1] / 2) * D * P.k
        boxes.push([target[0] - 12, target[1] - 12, target[0] + 12, target[1] + 12])
        write(name, target[0], Math.max(48, target[1] - Math.min(half, h / 2 - 40) - 9), '#ffffff', 13, null, true, 600)
      }

      if (names) {
        for (const b of others) {
          const q = put(P.at(b.ra, b.dec))
          if (!inside(q, 0) || b.name === name) continue
          t.fillStyle = '#ffe2b0'
          t.beginPath()
          t.arc(q[0], q[1], 3, 0, 2 * Math.PI)
          t.fill()
          write(b.name, q[0], q[1] - 8, '#ffe2b0', 12, b.id, false, 600)
        }
        if (c.span > 25) for (const k of conVecs ?? []) {
          const q = put(P.px(k.label))
          if (inside(q, 0)) write(k.name, q[0], q[1], 'rgba(150,180,245,0.85)', 11, `con:${k.id}`)
        }
        if (c.span > 3 && !photo) for (const s of STARS) {
          if (s.mag > (c.span > 60 ? 1.3 : 3)) break
          const q = s.name ? put(P.at(s.ra * 15, s.dec)) : null
          if (inside(q, 0)) write(s.name!, q[0], q[1] + 17, 'rgba(225,232,248,0.75)', 11, s.hip ? `star:${s.hip}` : null)
        }
        // Deep-sky objects: the wider the view, the brighter they must be.
        const lim = 15 - 5 * Math.log10(Math.max(1, c.span))
        const cand: { id: string; name: string; mag: number; q: [number, number]; maj: number; min: number; pa: number | null }[] = []
        for (const list of [DEEP_SKY, c.span < 40 ? loadedNgcTargets() : []])
          for (const d of list) {
            if (d.mag > lim) continue
            const q = put(P.px(dsoVec(d)))
            if (!inside(q, 0) || (target && Math.hypot(q[0] - target[0], q[1] - target[1]) < 5) || d.name === name) continue
            cand.push({ id: d.id, name: d.name, mag: d.mag, q, maj: d.size[0] / 60, min: d.size[1] / 60, pa: d.pa ?? null })
          }
        cand.sort((a, b) => a.mag - b.mag)
        const most = phone ? 10 : 24
        let n = 0
        for (const d of cand) {
          if (n >= most) break
          const a = (d.maj / 2) * D * P.k
          const b = (d.min / 2) * D * P.k
          if (a > w) continue
          const up = d.pa == null ? a : Math.hypot(a * Math.cos(d.pa * D), b * Math.sin(d.pa * D))
          const off = Math.max(5, up)
          if (![d.q[1] + off + 13, d.q[1] - off - 6].some((y) => write(d.name, d.q[0], y, 'rgba(246,190,130,0.95)', 11, d.id))) continue
          n++
          t.strokeStyle = 'rgba(246,190,130,0.6)'
          t.lineWidth = 1
          t.beginPath()
          const sense = fx * fy
          if (a < 4) t.arc(d.q[0], d.q[1], 4, 0, 2 * Math.PI)
          else t.ellipse(d.q[0], d.q[1], a, Math.max(2, b), d.pa == null ? 0 : -(90 + d.pa) * D * sense, 0, 2 * Math.PI)
          t.stroke()
        }
      }
      labels.current = found

      // Compass letters
      t.font = '600 11px ui-monospace, monospace'
      t.textAlign = 'center'
      t.fillStyle = 'rgba(170,190,230,0.75)'
      t.fillText('N', w / 2, fy > 0 ? 15 : h - 8)
      t.fillText('E', fx > 0 ? 10 : w - 10, h / 2 + 4)

      const across = frame.circular ? frame.w : Math.hypot(frame.w, frame.h)
      const next: Hud = {
        centre: centreText(((c.ra % 360) + 360) % 360, c.dec),
        field: field == null ? 'Whole sky' : `view ${fmtAngle(field)} wide`,
        // Off to one side, or so far out that the frame is a speck: offer the way back.
        away: !target || Math.hypot(target[0] - w / 2, target[1] - h / 2) > Math.min(w, h) * 0.15 || (across < 20 && (field ?? 360) > across * 8),
        tiny: enlarged || (!!body && rBody < minR),
        small: !!body && rBody < 14 && body.body !== 'Moon' && c.span < 8,
        inside: !mosaic && field != null && field < Math.min(frame.w, frame.h) * 0.7 ? across / field : null,
        hd: rBody * dpr > 330,
        // Beside a bright, magnified planet a camera records no stars, so the survey fades out.
        photoFade: body ? Math.round(Math.min(1, Math.max(0, (rBody - 6) / 30)) * 20) / 20 : 0,
      }
      setHud((p) => (p && (Object.keys(next) as (keyof Hud)[]).every((k) => p[k] === next[k]) ? p : next))
    }
    redraw()
  }, [big, body, comet, corners, decDeg, drawn, picImg, extent, frame, grid, lines, load, mag, mosaic, name, names, orient, others, panels, phone, photo, raDeg, reach, redraw, shape, targetRing, type])

  // ── Size ───────────────────────────────────────────────────────────────────────────────────
  const spanRef = useRef(spanFor)
  useEffect(() => {
    spanRef.current = spanFor
  }, [spanFor])
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const fit = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      if (!w || !h || (w === size.current.w && h === size.current.h)) return
      const was = size.current.w
      size.current = { w, h }
      const dpr = Math.min(2.5, window.devicePixelRatio || 1)
      for (const x of [under.current, over.current])
        if (x) {
          x.width = Math.round(w * dpr)
          x.height = Math.round(h * dpr)
        }
      const c = cam.current
      if (c) cam.current = { ...c, span: Math.min(maxSpan(w, h), (c.span * w) / was) }
      else cam.current = { ra: raDeg, dec: decDeg, span: spanRef.current(shot.current) }
      paint.current()
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [raDeg, decDeg])
  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current)
      cancelAnimationFrame(flight.current)
      raf.current = 0 // or redraw() would wait for a frame that never comes
    },
    [],
  )

  // A planet moves with the chosen time: keep looking at it. A new frame or mosaic: show it whole.
  const seen = useRef({ ra: raDeg, dec: decDeg })
  useEffect(() => {
    const { ra, dec } = seen.current
    seen.current = { ra: raDeg, dec: decDeg }
    if (cam.current && (ra !== raDeg || dec !== decDeg)) flyTo({ ...cam.current, ra: raDeg, dec: decDeg })
  }, [raDeg, decDeg, flyTo])
  const lastPanel = panels?.at(-1)
  const frameKey = `${frame.w}x${frame.h}:${lastPanel ? `${lastPanel.col}x${lastPanel.row}` : 0}`
  const lastKey = useRef(frameKey)
  useEffect(() => {
    if (lastKey.current === frameKey) return
    lastKey.current = frameKey
    show('frame')
  }, [frameKey, show])

  // ── Survey photos ──────────────────────────────────────────────────────────────────────────
  const firstSurvey = useRef(survey)
  useEffect(() => {
    const el = host.current
    if (background !== 'photo' || !el) return
    let dead = false
    // The sheet grows a little as it opens. Aladin measures itself once, so let that finish first.
    const settled = Promise.allSettled((el.closest('dialog')?.getAnimations() ?? []).map((m) => m.finished))
    Promise.all([loadAladin(), settled])
      .then(([A]) => {
        if (dead) return
        aladin.current = A.aladin(el, {
          survey: SURVEYS[firstSurvey.current].id,
          projection: 'SIN',
          fov: 60,
          target: `${seen.current.ra} ${seen.current.dec}`,
          cooFrame: 'ICRSd',
          showReticle: false,
          showZoomControl: false,
          showFullscreenControl: false,
          showLayersControl: false,
          showGotoControl: false,
          showShareControl: false,
          showSimbadPointerControl: false,
          showCooGridControl: false,
          showSettingsControl: false,
          showProjectionControl: false,
          showFrame: false,
          showFov: false,
          showCooLocation: false,
          showStatusBar: false,
          showContextMenu: false,
        })
        setLoad('ready')
      })
      .catch(() => !dead && setLoad('error'))
    return () => {
      dead = true
      aladin.current = null
      el.replaceChildren()
      setLoad('loading')
    }
  }, [background, attempt])
  useEffect(() => {
    if (load === 'ready' && firstSurvey.current !== survey) aladin.current?.setBaseImageLayer(SURVEYS[survey].id)
    firstSurvey.current = survey
  }, [survey, load])

  // Aladin sets a zoom of its own when it opens and when a survey arrives: put ours back.
  useEffect(() => {
    if (load !== 'ready') return
    const t = setInterval(() => {
      const want = cam.current && aladinZoom(cam.current.span)
      const has = aladin.current?.getZoomFactor()
      if (want && has && Math.abs(has / want - 1) > 1e-4) redraw()
    }, 200)
    return () => clearInterval(t)
  }, [load, redraw])

  // Sharper planet photos, fetched the first time someone zooms in.
  const wantHd = !!hud?.hd
  const bodyName = body?.body
  useEffect(() => {
    if (!wantHd || !bodyName) return
    let dead = false
    const srcs = [BODY_PHOTO[bodyName].hd, ...(bodyName === 'Saturn' ? [RING_PHOTO_HD] : [])]
    void Promise.all(
      srcs.map((src) => {
        const i = new Image()
        i.src = src
        return i.decode()
      }),
    ).then(
      () => !dead && setHdReady(true),
      () => {},
    )
    return () => {
      dead = true
    }
  }, [wantHd, bodyName])

  // The picture of a comet or asteroid, painted once it has arrived.
  const picSrc = drawn?.kind === 'comet' ? drawn.photo?.src : drawn?.look?.src
  useEffect(() => {
    if (!picSrc) return
    let dead = false
    const i = new Image()
    i.src = picSrc
    i.decode().then(
      () => !dead && setPic({ src: picSrc, img: i }),
      () => {},
    )
    return () => {
      dead = true
    }
  }, [picSrc])

  // ── Gestures ───────────────────────────────────────────────────────────────────────────────
  const gesture = useRef({ zoomBy, photo, orient })
  useEffect(() => {
    gesture.current = { zoomBy, photo, orient }
  }, [zoomBy, photo, orient])
  useEffect(() => {
    const el = over.current
    if (!el) return
    const touches = new Map<number, { x: number; y: number }>()
    let start: { x: number; y: number; t: number } | null = null
    let grabbed: [number, number] | null = null
    let gap = 0
    /** Pointer position in the un-turned view, which is what the camera works in. */
    const spot = (e: { clientX: number; clientY: number }) => {
      const b = el.getBoundingClientRect()
      const x = e.clientX - b.left
      const y = e.clientY - b.top
      const o = gesture.current.orient
      return { x: o === 'sky' ? x : b.width - x, y: o === 'inverted' ? b.height - y : y }
    }
    const under = (p: { x: number; y: number }) => (cam.current ? projector(cam.current, size.current.w, size.current.h, gesture.current.photo).sky(p.x, p.y) : null)
    const hold = (p: { x: number; y: number }) => {
      if (!cam.current || !grabbed) return
      cancelAnimationFrame(flight.current)
      cam.current = holdUnder(cam.current, grabbed, p.x, p.y, size.current.w, size.current.h, gesture.current.photo)
      redraw()
    }
    const middle = () => {
      const [a, b] = [...touches.values()]
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }
    }
    const down = (e: PointerEvent) => {
      if (e.button > 0) return
      el.setPointerCapture(e.pointerId)
      touches.set(e.pointerId, spot(e))
      if (touches.size === 1) {
        start = { x: e.clientX, y: e.clientY, t: e.timeStamp }
        grabbed = under(spot(e))
      } else if (touches.size === 2) {
        start = null
        const m = middle()
        gap = m.d
        grabbed = under(m)
      }
    }
    const move = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return
      touches.set(e.pointerId, spot(e))
      if (touches.size === 1) {
        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) return
        start = null
        hold(spot(e))
      } else if (touches.size === 2) {
        const m = middle()
        if (gap > 0) gesture.current.zoomBy(m.d / gap)
        gap = m.d
        hold(m)
      }
    }
    const up = (e: PointerEvent) => {
      if (!touches.delete(e.pointerId)) return
      if (touches.size === 1) grabbed = under([...touches.values()][0])
      if (start && e.type === 'pointerup' && e.timeStamp - start.t < 500) {
        // A tap: name the nearest labelled object.
        const b = el.getBoundingClientRect()
        const x = e.clientX - b.left
        const y = e.clientY - b.top
        const near = labels.current.map((l) => ({ l, d: Math.abs(l.x - x) / 2.5 + Math.abs(l.y - y) })).sort((p, q) => p.d - q.d)[0]
        setPicked(near && near.d < 24 && near.l.id ? { id: near.l.id, name: near.l.name } : null)
      }
      start = null
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      gesture.current.zoomBy(Math.exp(-Math.max(-160, Math.min(160, dy)) * (e.ctrlKey ? 0.012 : 0.0022)), spot(e))
    }
    const dbl = (e: MouseEvent) => gesture.current.zoomBy(2, spot(e), true)
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('dblclick', dbl)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('dblclick', dbl)
    }
  }, [redraw])

  const onKey = (e: React.KeyboardEvent) => {
    if (e.target !== wrap.current) return
    const c = cam.current
    const { w, h } = size.current
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (by && c) {
      const p = projector(c, w, h, photo).sky(w / 2 + by[0] * w * 0.12 * (orient === 'sky' ? 1 : -1), h / 2 + by[1] * h * 0.12 * (orient === 'inverted' ? -1 : 1))
      if (p) flyTo({ ...c, ra: p[0], dec: Math.max(-89.9, Math.min(89.9, p[1])) }, 160)
    } else if (e.key === '+' || e.key === '=') zoomBy(1.6, undefined, true)
    else if (e.key === '-') zoomBy(1 / 1.6, undefined, true)
    else if (e.key === '0') show('frame')
    else return
    e.preventDefault()
  }

  // Full screen: the browser's own where it exists; iPhones get the view stretched over the page.
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement && document.fullscreenElement === wrap.current)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])
  const toggleFull = () => {
    if (!document.fullscreenEnabled) setFull((f) => !f)
    else if (document.fullscreenElement) void document.exitFullscreen()
    else void wrap.current?.requestFullscreen()
  }

  const frameBig = reach > 0 && Math.min(frame.w, frame.h) > reach * 8
  type Act = 'in' | 'out' | 'fit' | 'names' | 'grid' | 'full'
  const press = (act: Act) => {
    if (act === 'in') zoomBy(1.8, undefined, true)
    else if (act === 'out') zoomBy(1 / 1.8, undefined, true)
    else if (act === 'fit') show('frame')
    else if (act === 'names') setNames((v) => !v)
    else if (act === 'grid') setGrid((v) => !v)
    else toggleFull()
  }
  const tools: { icon: LucideIcon; label: string; act: Act; on?: boolean }[] = [
    { icon: Plus, label: 'Zoom in', act: 'in' },
    { icon: Minus, label: 'Zoom out', act: 'out' },
    { icon: Scan, label: 'Fit the frame', act: 'fit' },
    { icon: Tag, label: 'Names', act: 'names', on: names },
    { icon: Grid2x2, label: 'Coordinate grid', act: 'grid', on: grid },
    { icon: full ? Shrink : Expand, label: full ? 'Leave full screen' : 'Full screen', act: 'full' },
  ]

  return (
    <div
      ref={wrap}
      tabIndex={0}
      role="application"
      aria-roledescription="sky view"
      aria-label={`Framing view of ${name}: ${frameLabel}. Arrow keys look around, plus and minus zoom, 0 goes back to the frame.`}
      onKeyDown={onKey}
      className={`isolate overflow-hidden bg-[#03050c] select-none ${
        full ? 'fixed inset-0 z-50 h-[100dvh] w-screen' : 'relative aspect-square w-full rounded-xl border border-[var(--sp-border)] sm:aspect-[4/3]'
      }`}
    >
      {/* A turned view turns the picture only; Aladin's logo stays readable. */}
      <div
        className="absolute inset-0 transition-opacity duration-200"
        style={{ opacity: photo ? 1 - (hud?.photoFade ?? 0) : 0 }}
        data-orient={orient}
      >
        <div ref={host} className="sp-aladin" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden inert />
      </div>
      <canvas ref={under} className="pointer-events-none absolute inset-0 size-full" aria-hidden />
      <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden>
        <g ref={disk}>{body && <BodyDisk body={body} r={100} hd={hdReady} />}</g>
      </svg>
      <canvas ref={over} className="absolute inset-0 size-full cursor-grab touch-none active:cursor-grabbing" aria-hidden />

      <span className="pointer-events-none absolute top-2 left-2 max-w-[calc(100%-68px)] rounded-md bg-black/55 px-2 py-1 text-[11px] text-[#cfe0ff] backdrop-blur-sm sm:max-w-[70%] sm:truncate">{frameLabel}</span>

      <div className="absolute top-2 right-2 flex flex-col gap-1">
        {tools.map(({ icon: Icon, label, act, on }) => (
          <button key={label} type="button" onClick={() => press(act)} aria-label={label} title={label} aria-pressed={on} className={`sp-btn sp-btn-icon backdrop-blur-md ${on ? 'border-[var(--sp-accent-hi)] text-[var(--sp-accent-hi)]' : ''}`}>
            <Icon className="size-3.5" aria-hidden />
          </button>
        ))}
      </div>

      {background === 'photo' && load === 'loading' && (
        <span className="pointer-events-none absolute top-1/2 left-1/2 flex -translate-1/2 items-center gap-2 rounded-md bg-black/55 px-2.5 py-1.5 text-[12px] text-[var(--sp-text-2)]">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Loading sky photo…
        </span>
      )}

      {body && hud?.small && !hud.away && (
        <button
          type="button"
          onClick={() => show('close')}
          aria-label={`Zoom in on ${inText(name)}`}
          className="absolute right-2 bottom-12 hidden rounded-lg border border-[var(--sp-border-strong)] bg-[#060913]/85 p-1 text-[10.5px] text-[var(--sp-text-2)] sm:block"
        >
          <svg viewBox="-60 -50 120 100" className="block h-[84px] w-[104px]" aria-hidden>
            <g transform={orient === 'mirror' ? 'scale(-1 1)' : orient === 'inverted' ? 'rotate(180)' : undefined}>
              <BodyDisk body={body} r={body.ringTilt != null ? 23 : 40} />
            </g>
          </svg>
          Enlarged · {body.diameterArcsec.toFixed(1)}″
        </button>
      )}

      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-col items-start gap-1.5 pr-11">
        <div className="flex flex-wrap items-center gap-1.5 [&>*]:pointer-events-auto">
          {picked && onPick ? (
            <button type="button" className="sp-btn sp-btn-sm sp-btn-primary max-w-full" onClick={() => onPick(picked.id)}>
              <Scan className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">Frame {picked.name}</span>
            </button>
          ) : null}
          {hud?.away ? (
            <button type="button" className="sp-btn sp-btn-sm max-w-full backdrop-blur-md" onClick={() => show(shot.current)}>
              <Undo2 className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">Back to {name}</span>
            </button>
          ) : frameBig ? (
            hud?.inside ? (
              <button type="button" className="sp-btn sp-btn-sm backdrop-blur-md" onClick={() => show('frame')}>
                <Scan className="size-3.5" aria-hidden /> Show full frame
              </button>
            ) : (
              <button type="button" className="sp-btn sp-btn-sm max-w-full backdrop-blur-md" onClick={() => show('close')}>
                <Plus className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">Zoom in on {inText(name)}</span>
              </button>
            )
          ) : null}
        </div>
        {drawn && (
          <span className="max-w-[340px] rounded-md bg-black/65 px-2 py-1 text-[11.5px] leading-snug text-pretty text-[#c9f0e4]">
            {drawnNote(drawn)}
          </span>
        )}
        {hud && (
          <span className="rounded-md bg-black/50 px-1.5 py-0.5 text-[10.5px] leading-snug text-[rgba(200,214,245,0.9)]">
            {hud.centre} · {hud.field}
            {hud.inside && hud.inside >= 1.5 && !hud.away ? ` · your frame is ${hud.inside < 10 ? hud.inside.toFixed(1) : Math.round(hud.inside)}× wider` : ''}
            {hud.tiny && !hud.away ? ` · ${name} drawn larger than it is, to stay visible` : ''}
          </span>
        )}
      </div>

      {background === 'photo' && load === 'error' && (
        <div className="absolute top-10 left-2 flex max-w-[calc(100%-68px)] items-center gap-2 rounded-md bg-black/65 px-2 py-1 text-[11.5px] text-[var(--sp-text-2)]">
          Sky photo didn’t load. Showing the chart.
          <button type="button" className="sp-btn sp-btn-sm" onClick={() => (setLoad('loading'), setAttempt((n) => n + 1))}>
            <RotateCw className="size-3.5" aria-hidden /> Retry
          </button>
        </div>
      )}
    </div>
  )
}

/** Faintest stars drawn at a zoom, so wide views stay readable. */
const starLimit = (span: number) => (span > 60 ? 5 : span > FAINT_SPAN ? 6.2 : Math.min(FAINT_LIMIT, 7 + 4.3 * Math.log10(FAINT_SPAN / span)))

/**
 * The target itself on the star chart, as star atlases mark it: a soft glow for galaxies and nebulae,
 * a dotted ring for open clusters, a ring with a cross for globulars, a ring with four ticks for
 * planetary nebulae. Always big enough to see, however far out the view is.
 */
function drawSymbol(g: CanvasRenderingContext2D, [x, y]: [number, number], px: (deg: number) => number, type: TargetType | null, s: { maj: number; min: number; pa: number }, sense: number, pictured: boolean) {
  const a = Math.max(7, px(s.maj))
  const b = Math.max(type === 'galaxy' ? 3.5 : 7, px(s.min || s.maj))
  const glow = (rgb: string, core: number) => {
    const f = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    f.addColorStop(0, `rgba(${rgb},${core})`)
    f.addColorStop(0.3, `rgba(${rgb},${core * 0.5})`)
    f.addColorStop(1, `rgba(${rgb},0)`)
    g.save()
    g.scale(a, b)
    g.fillStyle = f
    g.beginPath()
    g.arc(0, 0, 1, 0, 2 * Math.PI)
    g.fill()
    g.restore()
  }
  const mark = (color: string, dash: number[] = []) => {
    g.strokeStyle = color
    g.lineWidth = 1.5
    g.setLineDash(dash)
    g.beginPath()
    g.ellipse(0, 0, a, b, 0, 0, 2 * Math.PI)
    g.stroke()
    g.setLineDash([])
  }
  const ticks = (color: string, from: number, to: number) => {
    g.strokeStyle = color
    g.lineWidth = 1.5
    g.beginPath()
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      g.moveTo(i * a * from, j * b * from)
      g.lineTo(i * a * to, j * b * to)
    }
    g.stroke()
  }
  g.save()
  g.translate(x, y)
  // The canvas turns clockwise from "right"; a position angle runs from north through east (left).
  g.rotate(-(90 + s.pa) * D * sense)
  if (type === 'galaxy') glow('255,232,200', 0.85)
  else if (type === 'emission' || type === 'snr') glow('240,120,120', 0.6)
  else if (type === 'reflection') glow('140,175,255', 0.6)
  else if (type === 'nebula' || type === 'star-cloud') glow('200,205,235', 0.45)
  else if (type === 'dark-nebula') mark('rgba(190,200,225,0.7)', [2, 4])
  else if (type === 'open-cluster') mark('rgba(255,226,140,0.9)', [2, 4])
  else if (type === 'globular') {
    if (!pictured) glow('255,236,190', 0.6)
    mark('rgba(255,226,140,0.9)')
    if (!pictured) ticks('rgba(255,226,140,0.45)', 0, 1)
  } else if (type === 'planetary') {
    if (!pictured) glow('120,225,220', 0.8)
    mark('rgba(130,230,225,0.9)')
    ticks('rgba(130,230,225,0.9)', 1, 1.7)
  } else {
    // Stars, double stars and typed coordinates: a crosshair with an open middle.
    g.rotate((90 + s.pa) * D * sense)
    ticks('rgba(255,255,255,0.8)', 1.3, 2.4)
  }
  g.restore()
}

/** What the drawing in the middle is, in plain words. */
function drawnNote(d: NonNullable<PlanSubject['drawn']>) {
  if (d.kind === 'asteroid') return d.look?.pic === 'photo' ? 'Real image, drawn far larger than life. In your photo it looks like a star.' : d.look?.pic ? 'Its measured shape, drawn far larger than life. In your photo it looks like a star.' : 'We have no image of this asteroid. In your photo it looks like a star.'
  if (!d.photo) return 'We have no image of this comet. This outline of its glow and tail is an estimate.'
  return `Photo from ${takenOn(d.photo.date)}, ${d.photo.tailPa != null && !tailHidden(d.look) ? 'turned and sized' : 'sized'} for your night. Dashed: the glow and tail we expect.`
}

/** Two steps on the canvas, a degree north and a degree east at the target, and which way is which. */
interface Compass { n: [number, number]; e: [number, number] }

/**
 * A comet as we expect it: its photo from another night where we have one, or a soft glow and a tail,
 * inside dashed edges that show our estimate. At true size, or larger where it would be too small to
 * see; true then.
 */
function drawComet(g: CanvasRenderingContext2D, [x, y]: [number, number], c: CometLook, path: readonly ([number, number] | null)[], pxPerDeg: number, photo: { img: HTMLImageElement; wide: number; turn: number } | null, sky: Compass): boolean {
  const real = (c.coma / 2) * pxPerDeg
  const pts = path.filter((q) => q !== null).map(([a, b]) => [a - x, b - y])
  const end = pts.at(-1) ?? [0, 0]
  const long = Math.hypot(end[0], end[1])
  const tail = !tailHidden(c) && pts.length > 1 && long > 0
  const grow = Math.max(1, 7 / real, tail ? Math.min(30 / long, 14 / real) : 1)
  const r = real * grow
  g.save()
  g.translate(x, y)
  if (photo) picture(g, photo.img, photo.wide * grow, photo.turn, sky)
  if (tail) {
    // It leaves the head as wide as the glow's middle and spreads a little on its way.
    const side = (s: number) =>
      pts.map(([a, b], i) => {
        const [p, q] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]]
        const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
        const w = s * (r * 0.75 + (long * grow * 0.1 * i) / (pts.length - 1))
        return [a * grow - ((q[1] - p[1]) / d) * w, b * grow + ((q[0] - p[0]) / d) * w]
      })
    const [l, m] = [side(1), side(-1)]
    if (!photo) {
      const f = g.createLinearGradient(0, 0, end[0] * grow, end[1] * grow)
      f.addColorStop(0, 'rgba(160,235,218,0)')
      f.addColorStop(Math.min(0.9, r / (long * grow)), 'rgba(160,235,218,0.4)')
      f.addColorStop(1, 'rgba(160,235,218,0.04)')
      g.fillStyle = f
      g.beginPath()
      for (const [a, b] of [...l, ...m.toReversed()]) g.lineTo(a, b)
      g.closePath()
      g.fill()
    }
    g.setLineDash([4, 4])
    g.strokeStyle = 'rgba(170,240,224,0.75)'
    g.lineWidth = 1.2
    g.beginPath()
    // The edges start where the tail comes out of the glow.
    for (const edge of [l, m]) {
      let pen = false
      for (const [a, b] of edge) {
        if (Math.hypot(a, b) < r) continue
        if (pen) g.lineTo(a, b)
        else g.moveTo(a, b)
        pen = true
      }
    }
    g.stroke()
  }
  g.beginPath()
  g.arc(0, 0, r, 0, 2 * Math.PI)
  if (!photo) {
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, r)
    glow.addColorStop(0, 'rgba(225,255,246,0.95)')
    glow.addColorStop(0.25, 'rgba(170,240,224,0.5)')
    glow.addColorStop(1, 'rgba(150,232,214,0.06)')
    g.fillStyle = glow
    g.fill()
  }
  g.setLineDash([4, 4])
  g.strokeStyle = 'rgba(190,248,234,0.9)'
  g.lineWidth = 1.2
  g.stroke()
  g.restore()
  return grow > 1.05
}

/** A square picture with north up, `wide` degrees across, laid on the sky and turned from north through east. */
function picture(g: CanvasRenderingContext2D, img: HTMLImageElement, wide: number, turn: number, { n, e }: Compass) {
  const [c, s] = [Math.cos(turn * D) * wide, Math.sin(turn * D) * wide]
  g.save()
  g.transform(s * n[0] - c * e[0], s * n[1] - c * e[1], -c * n[0] - s * e[0], -c * n[1] - s * e[1], 0, 0)
  g.drawImage(img, -0.5, -0.5, 1, 1)
  g.restore()
}

/** An asteroid's picture, or a dashed disk without one: always larger than it is, or it would be a dot. */
function drawAsteroid(g: CanvasRenderingContext2D, [x, y]: [number, number], rPx: number, photo: { img: HTMLImageElement; ratio: number } | null, sky: Compass): boolean {
  const r = Math.max(rPx, 20)
  g.save()
  g.translate(x, y)
  if (photo) {
    g.shadowColor = 'rgba(3,5,12,0.9)'
    g.shadowBlur = 10
    picture(g, photo.img, (2 * r * photo.ratio) / Math.hypot(...sky.n), 0, sky)
  } else {
    g.fillStyle = 'rgba(214,200,170,0.28)'
    g.strokeStyle = 'rgba(240,222,180,0.95)'
    g.lineWidth = 1.4
    g.setLineDash([4, 4])
    g.beginPath()
    g.arc(0, 0, r, 0, 2 * Math.PI)
    g.fill()
    g.stroke()
  }
  g.restore()
  return r > rPx * 1.05
}

/** RA/Dec lines at a round spacing for the zoom, labelled along the left and bottom edges. */
function drawGrid(t: CanvasRenderingContext2D, P: Projector, c: SkyCamera, put: (q: [number, number] | null) => [number, number] | null, w: number, h: number) {
  const step = GRID_STEPS.find((s) => c.span / s >= 4) ?? GRID_STEPS[GRID_STEPS.length - 1]
  const reach = Math.min(90, c.span * 0.75)
  const lo = Math.max(-90, c.dec - reach)
  const hi = Math.min(90, c.dec + reach)
  const pole = Math.max(Math.abs(lo), Math.abs(hi)) > 85
  const cos = Math.cos(c.dec * D)
  // Lines of RA spread apart towards the pole: use the round step nearest the same spacing.
  const raStep = [...GRID_STEPS].reverse().find((s) => s >= Math.min(30, step / Math.max(0.05, cos) / 1.5)) ?? 30
  const raReach = pole ? 180 : Math.min(180, reach / Math.max(0.05, Math.cos(Math.max(Math.abs(lo), Math.abs(hi)) * D)))
  t.strokeStyle = 'rgba(130,160,220,0.28)'
  t.fillStyle = 'rgba(170,190,235,0.8)'
  t.lineWidth = 1
  t.font = '10px ui-monospace, monospace'
  const line = (pts: [number, number][], text: string, edge: 'left' | 'bottom') => {
    t.beginPath()
    let last: [number, number] | null = null
    let mark: [number, number] | null = null
    for (const [r, d] of pts) {
      const q = put(P.at(r, d))
      if (q) {
        if (last) t.lineTo(q[0], q[1])
        else t.moveTo(q[0], q[1])
        if (last && !mark) {
          const [i, at] = edge === 'left' ? [0, 4] : [1, h - 46]
          if ((last[i] - at) * (q[i] - at) <= 0 && q[0] > 0 && q[0] < w - 40 && q[1] > 30 && q[1] < h - 40) mark = q
        }
      }
      last = q
    }
    t.stroke()
    if (mark) {
      t.textAlign = 'left'
      t.fillText(text, mark[0] + 4, mark[1] - 3)
    }
  }
  const N = 48
  for (let d = Math.ceil(lo / step) * step; d <= hi + 1e-9; d += step)
    line(Array.from({ length: N + 1 }, (_, i) => [c.ra - raReach + (2 * raReach * i) / N, d]), decText(d, step), 'left')
  const a = Math.ceil((c.ra - raReach) / raStep) * raStep
  for (let r = a; r <= c.ra + raReach + 1e-9 && r < a + 360; r += raStep)
    line(Array.from({ length: N + 1 }, (_, i) => [r, lo + ((hi - lo) * i) / N]), raText(r), 'bottom')
}
const decText = (d: number, step: number) => {
  const m = Math.round(Math.abs(d) * 60)
  return `${d < -1e-9 ? '−' : '+'}${Math.floor(m / 60)}°${step < 1 ? `${two(m % 60)}′` : ''}`
}
const raText = (r: number) => {
  const s = Math.round((((r % 360) + 360) % 360) * 240) % 86400
  return `${Math.floor(s / 3600)}h${s % 3600 ? `${two(Math.floor((s % 3600) / 60))}m` : ''}${s % 60 ? `${two(s % 60)}s` : ''}`
}
