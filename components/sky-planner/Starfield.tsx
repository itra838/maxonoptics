'use client'
// Ambient background for onboarding / empty states: a slow orbital drift of stars around a
// celestial pole. Canvas 2D, ≤ 30 fps, pauses when hidden, static when reduced motion is preferred.
import { useEffect, useRef } from 'react'

export function Starfield({ night }: { night: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let w = 0
    let h = 0
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    const stars = Array.from({ length: 520 }, () => ({
      r: Math.sqrt(rnd()) * 1.15,
      a: rnd() * Math.PI * 2,
      m: Math.pow(rnd(), 3),
      tw: rnd() * 6.28,
    }))
    const resize = () => {
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    let raf = 0
    let last = 0
    const draw = (now: number) => {
      raf = reduce ? 0 : requestAnimationFrame(draw)
      if (now - last < 33) return
      last = now
      const t = now / 1000
      ctx.clearRect(0, 0, w, h)
      // Pole sits above the top-right so arcs sweep across the card area.
      const cx = w * 0.78
      const cy = -h * 0.12
      const R = Math.hypot(w, h) * 1.05
      const rot = t * 0.006
      for (const s of stars) {
        const ang = s.a + rot
        const x = cx + Math.cos(ang) * s.r * R
        const y = cy + Math.sin(ang) * s.r * R
        if (x < -2 || y < -2 || x > w + 2 || y > h + 2) continue
        const tw = reduce ? 1 : 0.78 + 0.22 * Math.sin(t * 1.3 + s.tw)
        const a = (0.18 + 0.82 * s.m) * tw
        const size = 0.5 + s.m * 1.3
        ctx.fillStyle = night ? `rgba(255,50,30,${a * 0.7})` : `rgba(220,230,255,${a})`
        ctx.fillRect(x - size / 2, y - size / 2, size, size)
      }
    }
    if (reduce) draw(performance.now() + 1000)
    else raf = requestAnimationFrame(draw)
    const onVis = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf)
        raf = 0
      } else if (!reduce && !raf) raf = requestAnimationFrame(draw)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [night])
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      <canvas ref={ref} className="h-full w-full" />
      <div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(120% 80% at 50% 110%, color-mix(in srgb, var(--sp-accent) 14%, transparent), transparent 60%)' }}
      />
    </div>
  )
}
