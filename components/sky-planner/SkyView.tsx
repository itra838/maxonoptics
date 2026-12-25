'use client'
// 360° Street-View-style sky panorama. Drag to pan azimuth / tilt altitude, wheel or pinch to zoom,
// arrow keys to look around, click/tap to inspect. Drag has momentum and eases out (spring-like decay).
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { CloudFog } from 'lucide-react'
import { SkyRenderer, screenDelta, type SkyCamera, type SkyScene } from '@/lib/astronomy/sky-renderer'
import { followView, offsetOf, type SkyPoint } from '@/lib/sky-planner/follow'

export interface SkyViewHandle {
  lookAt(alt: number, az: number, fov?: number): void
  /** Viewport (client) coordinates of an alt/az direction, or null if it is off the canvas. */
  screenPoint(alt: number, az: number): { x: number; y: number } | null
}

const clampAlt = (a: number) => Math.max(-8, Math.min(89.5, a))
/** Close enough for the disk of Neptune, 2.3 arcseconds across. */
const clampFov = (f: number) => Math.max(0.02, Math.min(100, f))
const wrap = (a: number) => ((a % 360) + 360) % 360

export function SkyView({
  scene,
  follow,
  onPick,
  ref,
}: {
  scene: SkyScene
  /** what the visitor chose: while it is in the picture, the view turns with it as the time changes */
  follow: (SkyPoint & { id: string }) | null
  onPick: (id: string | null) => void
  ref?: Ref<SkyViewHandle>
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<SkyRenderer | null>(null)
  const cam = useRef<SkyCamera>({ az: 180, alt: 32, fov: 75 })
  const vel = useRef({ az: 0, alt: 0 })
  const tween = useRef<{ from: SkyCamera; to: SkyCamera; t0: number; dur: number } | null>(null)
  const dirty = useRef(true)
  // What the view follows, where it was, and how the view was aimed at it. `aimed` is set when the visitor
  // or a button turns the view: the aim is then read afresh, and a target out of the picture is let go.
  const tracked = useRef<{ id: string; at: SkyPoint; offset: SkyPoint | null } | null>(null)
  const aimed = useRef(true)
  const [readout, setReadout] = useState({ az: 180, alt: 32, fov: 75 })
  const [failed, setFailed] = useState(false)
  const onPickRef = useRef(onPick)
  useEffect(() => {
    onPickRef.current = onPick
  }, [onPick])

  useImperativeHandle(ref, () => ({
    lookAt(alt: number, az: number, fov?: number) {
      const from = { ...cam.current }
      // Shortest way round in azimuth.
      let d = wrap(az) - wrap(from.az)
      if (d > 180) d -= 360
      if (d < -180) d += 360
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const to = { az: from.az + d, alt: clampAlt(Math.max(alt, 4)), fov: clampFov(fov ?? Math.min(from.fov, 60)) }
      vel.current = { az: 0, alt: 0 }
      aimed.current = true
      if (reduce) {
        cam.current = to
        dirty.current = true
      } else tween.current = { from, to, t0: performance.now(), dur: 650 }
    },
    screenPoint(alt: number, az: number) {
      const el = canvasRef.current
      const p = rendererRef.current?.screenOf(alt, az, cam.current)
      if (!el || !p) return null
      const r = el.getBoundingClientRect()
      if (p[0] < 0 || p[1] < 0 || p[0] > r.width || p[1] > r.height) return null
      return { x: r.left + p[0], y: r.top + p[1] }
    },
  }))

  // Renderer lifecycle + frame loop.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let r: SkyRenderer
    try {
      r = new SkyRenderer(canvas)
    } catch {
      queueMicrotask(() => setFailed(true))
      return
    }
    rendererRef.current = r
    r.onPhoto = () => {
      dirty.current = true
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const fit = () => {
      r.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio || 1)
      dirty.current = true
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(canvas)

    let raf = 0
    let lastAtmo = 0
    let lastReadout = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const c = cam.current
      const tw = tween.current
      if (tw) {
        const k = Math.min(1, (now - tw.t0) / tw.dur)
        const e = 1 - Math.pow(1 - k, 4) // strong ease-out
        c.az = tw.from.az + (tw.to.az - tw.from.az) * e
        c.alt = tw.from.alt + (tw.to.alt - tw.from.alt) * e
        c.fov = tw.from.fov + (tw.to.fov - tw.from.fov) * e
        if (k >= 1) tween.current = null
        dirty.current = true
      } else if (Math.abs(vel.current.az) > 0.002 || Math.abs(vel.current.alt) > 0.002) {
        c.az += vel.current.az
        c.alt = clampAlt(c.alt + vel.current.alt)
        vel.current.az *= 0.92
        vel.current.alt *= 0.92
        dirty.current = true
      }
      const animate = !reduce.matches
      // Clouds drift and stars scintillate: re-render ~20 fps when idle, every frame while moving.
      if (dirty.current || (animate && now - lastAtmo > 50)) {
        lastAtmo = now
        dirty.current = false
        // A coarse frame while moving asks for one more pass to refine the still image.
        if (r.render(c, now / 1000, animate)) dirty.current = true
        if (now - lastReadout > 100) {
          lastReadout = now
          setReadout({ az: wrap(c.az), alt: c.alt, fov: c.fov })
        }
      }
    }
    raf = requestAnimationFrame(loop)
    const onVis = () => {
      cancelAnimationFrame(raf)
      if (!document.hidden) raf = requestAnimationFrame(loop)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      rendererRef.current = null
    }
  }, [])

  useEffect(() => {
    const r = rendererRef.current
    if (!r) return
    r.setScene(scene)
    dirty.current = true
  }, [scene])

  const { id: followId = null, alt: followAlt = 0, az: followAz = 0 } = follow ?? {}
  useEffect(() => {
    if (followId === null) {
      tracked.current = null
      return
    }
    const at = { alt: followAlt, az: followAz }
    const was = tracked.current?.id === followId ? tracked.current : null
    const cam0 = tween.current?.to ?? cam.current
    let offset = was?.offset ?? null
    if (!was || aimed.current) {
      const from = was?.at ?? at
      const el = canvasRef.current
      const p = rendererRef.current?.screenOf(from.alt, from.az, cam0)
      offset = p && el && p[0] >= 0 && p[1] >= 0 && p[0] <= el.clientWidth && p[1] <= el.clientHeight ? offsetOf(cam0, from) : null
      aimed.current = false
    }
    tracked.current = { id: followId, at, offset }
    const to = offset && was ? followView(cam0, offset, at) : null
    if (!to) return
    const next = { ...cam0, az: to.az, alt: clampAlt(to.alt) }
    const far = Math.hypot(next.alt - cam.current.alt, next.az - cam.current.az) > 15
    vel.current = { az: 0, alt: 0 }
    if (far && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) tween.current = { from: { ...cam.current }, to: next, t0: performance.now(), dur: 450 }
    else {
      tween.current = null
      cam.current = next
    }
    dirty.current = true
  }, [followId, followAlt, followAz])

  // Pointer: one-finger drag pans, two-finger pinch zooms, a short tap picks.
  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const pts = new Map<number, { x: number; y: number }>()
    let down: { x: number; y: number; t: number; moved: boolean } | null = null
    let pinch: { d: number; fov: number } | null = null
    let lastMove = { x: 0, y: 0, t: 0 }
    // A finger wobbles more than a mouse, so a tap may drift further and still count.
    const slop = (e: PointerEvent) => (e.pointerType === 'touch' ? 10 : 4)

    const onDown = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId)
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
      tween.current = null
      aimed.current = true
      vel.current = { az: 0, alt: 0 }
      if (pts.size === 1) {
        down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false }
        lastMove = { x: e.clientX, y: e.clientY, t: performance.now() }
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()]
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: cam.current.fov }
        if (down) down.moved = true
      }
    }
    const onMove = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return
      const prev = pts.get(e.pointerId)!
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        cam.current.fov = clampFov((pinch.fov * pinch.d) / Math.max(10, d))
        dirty.current = true
        return
      }
      if (pts.size !== 1 || !down) return
      const dx = e.clientX - prev.x
      const dy = e.clientY - prev.y
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > slop(e)) down.moved = true
      const d = screenDelta(cam.current, el.clientHeight, dx, dy)
      cam.current.az += d.daz
      cam.current.alt = clampAlt(cam.current.alt + d.dalt)
      const now = performance.now()
      const dt = Math.max(8, now - lastMove.t)
      const dv = screenDelta(cam.current, el.clientHeight, e.clientX - lastMove.x, e.clientY - lastMove.y)
      vel.current = { az: (dv.daz / dt) * 16, alt: (dv.dalt / dt) * 16 }
      lastMove = { x: e.clientX, y: e.clientY, t: now }
      dirty.current = true
    }
    const onUp = (e: PointerEvent) => {
      pts.delete(e.pointerId)
      if (pts.size < 2) pinch = null
      if (pts.size === 0) {
        if (down && !down.moved && performance.now() - down.t < 400) {
          const rect = el.getBoundingClientRect()
          onPickRef.current(rendererRef.current?.pick(e.clientX - rect.left, e.clientY - rect.top) ?? null)
          vel.current = { az: 0, alt: 0 }
        } else if (performance.now() - lastMove.t > 80) {
          vel.current = { az: 0, alt: 0 } // released after holding still: no fling
        }
        down = null
      }
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      tween.current = null
      aimed.current = true
      cam.current.fov = clampFov(cam.current.fov * Math.exp(e.deltaY * 0.0012))
      dirty.current = true
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
      el.removeEventListener('wheel', onWheel)
    }
  }, [])

  const onKey = (e: React.KeyboardEvent) => {
    const c = cam.current
    const step = c.fov / 12
    const map: Record<string, () => void> = {
      ArrowLeft: () => (c.az -= step),
      ArrowRight: () => (c.az += step),
      ArrowUp: () => (c.alt = clampAlt(c.alt + step)),
      ArrowDown: () => (c.alt = clampAlt(c.alt - step)),
      '+': () => (c.fov = clampFov(c.fov / 1.2)),
      '=': () => (c.fov = clampFov(c.fov / 1.2)),
      '-': () => (c.fov = clampFov(c.fov * 1.2)),
    }
    const fn = map[e.key]
    if (fn) {
      e.preventDefault()
      tween.current = null
      aimed.current = true
      fn()
      dirty.current = true
    }
  }

  const cloudLevel = scene.variables.cloudinessLevel
  const cardinal = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(readout.az / 45) % 8]

  return (
    <div className="relative h-full w-full overflow-hidden">
      {failed ? (
        <div className="grid h-full place-items-center p-6 text-center text-[var(--sp-text-2)]">This browser can’t draw the sky view (Canvas unavailable).</div>
      ) : (
        <canvas
          ref={canvasRef}
          className="sp-sky-canvas block h-full w-full"
          tabIndex={0}
          role="img"
          aria-label={`Interactive sky view facing ${cardinal}, ${Math.round(readout.alt)} degrees up. Drag or use arrow keys to look around; plus and minus to zoom.`}
          onKeyDown={onKey}
        />
      )}
      {cloudLevel >= 6 && (
        <div role="note" className="sp-fade-in pointer-events-none absolute top-[112px] left-1/2 sm:top-[52px] flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--sp-border-strong)_70%,transparent)] bg-[color-mix(in_srgb,var(--sp-bg)_68%,transparent)] px-3 py-1 text-[11.5px] whitespace-nowrap text-[var(--sp-text-2)] backdrop-blur-sm">
          <CloudFog className="size-3.5 text-[var(--sp-text-3)]" aria-hidden />
          {cloudLevel >= 9 ? 'Overcast: clouds will block the view' : 'Clouds will obstruct parts of the view'}
        </div>
      )}
      <div className="sp-num pointer-events-none absolute bottom-3 left-3 rounded-md bg-[color-mix(in_srgb,var(--sp-bg)_70%,transparent)] px-2 py-1 text-[11px] text-[var(--sp-text-2)]">
        {cardinal} {Math.round(readout.az)}° · Alt {Math.round(readout.alt)}° · FOV {readout.fov < 1 ? `${(readout.fov * 60).toFixed(readout.fov < 0.17 ? 1 : 0)}′` : `${readout.fov < 10 ? readout.fov.toFixed(1) : Math.round(readout.fov)}°`}
      </div>
    </div>
  )
}
