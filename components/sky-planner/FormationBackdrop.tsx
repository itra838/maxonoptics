'use client'
// Setup backdrop: a deep, layered starfield in slow orbit around the pole, a faint Milky Way haze,
// and real constellations assembling from drifting stars — stars glide into their true relative
// positions (d3-celestial figures), the figure lines draw in, the name surfaces, then the stars
// disperse and the next one forms. Canvas 2D, pauses when hidden. With reduced motion it renders
// one still, fully formed constellation and nothing moves.
import { useEffect, useRef } from 'react'
import { CONSTELLATIONS, STARS } from '@/lib/astronomy/star-catalog'

const SEQUENCE = ['Ori', 'Cas', 'Cyg', 'UMa', 'Sco', 'Leo', 'Lyr', 'Gem', 'Cru', 'Peg', 'Tau', 'CrB']
const CYCLE = 11.5 // seconds per constellation

interface Formation {
  name: string
  pts: { x: number; y: number; mag: number }[] // normalized −1…1
  segs: [number, number][]
}

type V3 = [number, number, number]
const vec = (raH: number, dec: number): V3 => {
  const a = raH * 15 * (Math.PI / 180)
  const d = dec * (Math.PI / 180)
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]
}
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

function buildFormation(id: string): Formation | null {
  const c = CONSTELLATIONS.find((k) => k.id === id)
  if (!c) return null
  const keyOf = (p: readonly [number, number]) => `${p[0].toFixed(3)},${p[1].toFixed(2)}`
  const idx = new Map<string, number>()
  const raw: (readonly [number, number])[] = []
  const segs: [number, number][] = []
  for (const line of c.lines) {
    let prev = -1
    for (const p of line) {
      const k = keyOf(p)
      let i = idx.get(k)
      if (i === undefined) {
        i = raw.length
        idx.set(k, i)
        raw.push(p)
      }
      if (prev >= 0 && prev !== i) segs.push([prev, i])
      prev = i
    }
  }
  // Tangent-plane (gnomonic) projection about the figure's centroid, east to the left as on the sky.
  const vs = raw.map(([ra, dec]) => vec(ra, dec))
  const cen = vs.reduce<V3>((s, v) => [s[0] + v[0], s[1] + v[1], s[2] + v[2]], [0, 0, 0])
  const n = Math.hypot(...cen)
  const C: V3 = [cen[0] / n, cen[1] / n, cen[2] / n]
  const E: V3 = [-C[1], C[0], 0].map((x) => x / Math.hypot(C[0], C[1])) as V3
  const N: V3 = [C[1] * E[2] - C[2] * E[1], C[2] * E[0] - C[0] * E[2], C[0] * E[1] - C[1] * E[0]]
  let pts = vs.map((v, i) => {
    const z = dot(v, C)
    const [ra, dec] = raw[i]
    // Magnitude of the catalogue star at this vertex.
    let mag = 4.5
    for (const s of STARS) {
      if (s.mag > 5.5) break
      if (Math.abs(s.dec - dec) < 0.15 && Math.abs(s.ra - ra) * 15 * Math.cos((dec * Math.PI) / 180) < 0.15) {
        mag = s.mag
        break
      }
    }
    return { x: -dot(v, E) / z, y: dot(v, N) / z, mag }
  })
  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 || 1
  pts = pts.map((p) => ({ ...p, x: (p.x - cx) / span, y: (p.y - cy) / span }))
  return { name: c.name, pts, segs }
}

const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)
const easeInOut = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

export function FormationBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const formations = SEQUENCE.map(buildFormation).filter((f): f is Formation => !!f)
    let seed = 11
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

    // Three depth layers: far (many, tiny, slow), mid, near (few, brighter, faster parallax).
    const layers = [
      { n: 900, size: [0.5, 1.0], alpha: [0.18, 0.55], speed: 0.0035 },
      { n: 320, size: [0.6, 1.15], alpha: [0.25, 0.7], speed: 0.005 },
      { n: 70, size: [1.0, 1.8], alpha: [0.5, 0.95], speed: 0.0068 },
    ].map((L) =>
      Array.from({ length: L.n }, () => {
        const m = Math.pow(rnd(), 2.2)
        const warm = rnd()
        return {
          r: Math.sqrt(rnd()) * 1.2,
          a: rnd() * Math.PI * 2,
          size: L.size[0] + (L.size[1] - L.size[0]) * m,
          alpha: L.alpha[0] + (L.alpha[1] - L.alpha[0]) * m,
          tw: rnd() * 6.28,
          col: warm > 0.9 ? '255,214,180' : warm > 0.75 ? '255,244,226' : warm < 0.2 ? '190,210,255' : '226,234,255',
          speed: L.speed,
        }
      }),
    )
    // Scattered start positions for formation stars (re-rolled each cycle).
    let starts: { x: number; y: number }[] = []
    let cycleIdx = -1

    let w = 0
    let h = 0
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let haze: HTMLCanvasElement | null = null
    const buildHaze = () => {
      // A faint diagonal Milky Way: soft band with mottled clouds, pre-rendered once per size.
      const c = document.createElement('canvas')
      const s = 0.25
      c.width = Math.max(1, Math.floor(w * s))
      c.height = Math.max(1, Math.floor(h * s))
      const x = c.getContext('2d')
      if (!x) return null
      const img = x.createImageData(c.width, c.height)
      const P = new Uint8Array(512).map(() => Math.floor(rnd() * 255))
      const noise = (u: number, v: number) => {
        const i = Math.floor(u), j = Math.floor(v)
        const fu = u - i, fv = v - j
        const h2 = (a: number, b: number) => P[(P[a & 255] + (b & 255)) & 511] / 255
        const su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv)
        const a = h2(i, j), b = h2(i + 1, j), cc = h2(i, j + 1), d = h2(i + 1, j + 1)
        return a + (b - a) * su + (cc - a) * sv + (a - b - cc + d) * su * sv
      }
      for (let j = 0; j < c.height; j++) {
        for (let i = 0; i < c.width; i++) {
          const u = i / c.width
          const v = j / c.height
          const d = (v - (0.95 - u * 0.75)) * 3.2 // distance from a diagonal band
          const band = Math.exp(-d * d)
          const f = noise(u * 7, v * 7) * 0.55 + noise(u * 15 + 3, v * 15) * 0.3 + noise(u * 31, v * 31 + 5) * 0.15
          const lane = 1 - 0.55 * Math.exp(-((d + 0.06) * (d + 0.06)) * 60) * noise(u * 11, v * 4)
          const I = band * (0.35 + 0.9 * f) * lane
          const k = (j * c.width + i) * 4
          img.data[k] = 150
          img.data[k + 1] = 165
          img.data[k + 2] = 215
          img.data[k + 3] = Math.min(255, I * 34)
        }
      }
      x.putImageData(img, 0, 0)
      return c
    }
    const resize = () => {
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      haze = buildHaze()
      if (reduce) draw(performance.now())
    }

    const placement = (k: number) => {
      // Wide screens: alternate left/right of the setup card. Narrow: above it, softly.
      if (w >= 1100) {
        const left = k % 2 === 0
        const size = Math.min(w * 0.13, h * 0.26, 230)
        return { cx: left ? w * 0.19 : w * 0.81, cy: h * 0.46, size, alpha: 1 }
      }
      return { cx: w / 2, cy: h * 0.84, size: Math.min(w * 0.3, h * 0.11), alpha: 0.6 }
    }

    let meteor: { x: number; y: number; vx: number; vy: number; t0: number } | null = null
    let nextMeteor = 6 + rnd() * 8

    const drawLabel = (text: string, x: number, y: number, a: number) => {
      const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
      ctx.font = '500 11px var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif'
      if ('letterSpacing' in c) c.letterSpacing = '3.5px'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = `rgba(170,192,240,${a})`
      ctx.fillText(text.toUpperCase(), x, y)
      if ('letterSpacing' in c) c.letterSpacing = '0px'
    }

    let raf = 0
    function draw(now: number) {
      const t = reduce ? 0 : now / 1000
      ctx!.clearRect(0, 0, w, h)
      if (haze) {
        ctx!.globalAlpha = 1
        ctx!.drawImage(haze, 0, 0, w, h)
      }
      // Background layers orbiting a pole above the top-right corner.
      const px = w * 0.8
      const py = -h * 0.15
      const R = Math.hypot(w, h) * 1.05
      for (const layer of layers) {
        for (const s of layer) {
          const ang = s.a + t * s.speed
          const x = px + Math.cos(ang) * s.r * R
          const y = py + Math.sin(ang) * s.r * R
          if (x < -3 || y < -3 || x > w + 3 || y > h + 3) continue
          const tw = reduce ? 1 : 0.75 + 0.25 * Math.sin(t * 1.4 + s.tw)
          ctx!.fillStyle = `rgba(${s.col},${s.alpha * tw})`
          ctx!.beginPath()
          ctx!.arc(x, y, s.size / 2, 0, Math.PI * 2)
          ctx!.fill()
        }
      }

      // Constellation formation.
      const k = reduce ? 0 : Math.floor(t / CYCLE)
      const f = formations[k % formations.length]
      if (f) {
        const lt = reduce ? 7 : t - k * CYCLE
        const pl = placement(k)
        if (k !== cycleIdx) {
          cycleIdx = k
          starts = f.pts.map(() => {
            const a = rnd() * Math.PI * 2
            const d = pl.size * (1.6 + rnd() * 1.8)
            return { x: pl.cx + Math.cos(a) * d, y: pl.cy + Math.sin(a) * d }
          })
        }
        const fadeOut = 1 - easeInOut((lt - 9.4) / 1.8)
        const pos = f.pts.map((p, i) => {
          const g = easeOut((lt - i * 0.09) / 3)
          const out = easeInOut((lt - 9.4) / 2)
          const tx = pl.cx + p.x * pl.size
          const ty = pl.cy - p.y * pl.size
          const sx = starts[i]?.x ?? tx
          const sy = starts[i]?.y ?? ty
          // Gather in, then drift gently outward as it dissolves.
          const x = sx + (tx - sx) * g + (tx - pl.cx) * out * 0.35
          const y = sy + (ty - sy) * g + (ty - pl.cy) * out * 0.35
          return { x, y, g }
        })
        // Lines draw in segment by segment after the stars settle.
        ctx!.lineWidth = 1
        ctx!.lineCap = 'round'
        f.segs.forEach(([a, b], i) => {
          const pr = easeOut((lt - 3.2 - i * (1.6 / Math.max(1, f.segs.length))) / 0.6)
          if (pr <= 0) return
          const A = pos[a]
          const B = pos[b]
          const dx = B.x - A.x
          const dy = B.y - A.y
          const len = Math.hypot(dx, dy) || 1
          const gap = Math.min(5, len * 0.2) / len
          ctx!.strokeStyle = `rgba(120,160,240,${0.5 * pl.alpha * fadeOut})`
          ctx!.beginPath()
          ctx!.moveTo(A.x + dx * gap, A.y + dy * gap)
          ctx!.lineTo(A.x + dx * gap + dx * (1 - 2 * gap) * pr, A.y + dy * gap + dy * (1 - 2 * gap) * pr)
          ctx!.stroke()
        })
        // Stars, with a short luminous trail while travelling.
        f.pts.forEach((p, i) => {
          const { x, y, g } = pos[i]
          const bright = Math.min(1, Math.max(0.25, (5.2 - p.mag) / 4.2))
          const a = (0.25 + 0.75 * g) * bright * pl.alpha * fadeOut
          if (a <= 0.01) return
          const rad = 0.8 + Math.max(0, 3.8 - p.mag) * 0.45
          if (!reduce && g > 0.02 && g < 0.98) {
            const s = starts[i]
            const tx = x + (s.x - x) * 0.12
            const ty = y + (s.y - y) * 0.12
            const grad = ctx!.createLinearGradient(x, y, tx, ty)
            grad.addColorStop(0, `rgba(210,225,255,${a * 0.5})`)
            grad.addColorStop(1, 'rgba(210,225,255,0)')
            ctx!.strokeStyle = grad
            ctx!.lineWidth = rad
            ctx!.beginPath()
            ctx!.moveTo(x, y)
            ctx!.lineTo(tx, ty)
            ctx!.stroke()
          }
          const glow = ctx!.createRadialGradient(x, y, 0, x, y, rad * 5)
          glow.addColorStop(0, `rgba(235,242,255,${a})`)
          glow.addColorStop(0.18, `rgba(200,218,255,${a * 0.45})`)
          glow.addColorStop(1, 'rgba(200,218,255,0)')
          ctx!.fillStyle = glow
          ctx!.fillRect(x - rad * 5, y - rad * 5, rad * 10, rad * 10)
          ctx!.fillStyle = `rgba(255,255,255,${a})`
          ctx!.beginPath()
          ctx!.arc(x, y, rad * 0.6, 0, Math.PI * 2)
          ctx!.fill()
        })
        const la = easeOut((lt - 4.8) / 1) * fadeOut * pl.alpha
        if (la > 0.01) drawLabel(f.name, pl.cx, pl.cy + pl.size + 30, 0.72 * la)
      }

      // A rare meteor.
      if (!reduce) {
        if (!meteor && t > nextMeteor) {
          meteor = { x: w * (0.2 + rnd() * 0.7), y: h * rnd() * 0.35, vx: -(260 + rnd() * 200), vy: 120 + rnd() * 90, t0: t }
          nextMeteor = t + 9 + rnd() * 12
        }
        if (meteor) {
          const mt = t - meteor.t0
          if (mt > 0.9) meteor = null
          else {
            const x = meteor.x + meteor.vx * mt
            const y = meteor.y + meteor.vy * mt
            const a = Math.sin((mt / 0.9) * Math.PI) * 0.8
            const grad = ctx!.createLinearGradient(x, y, x - meteor.vx * 0.18, y - meteor.vy * 0.18)
            grad.addColorStop(0, `rgba(255,255,255,${a})`)
            grad.addColorStop(1, 'rgba(255,255,255,0)')
            ctx!.strokeStyle = grad
            ctx!.lineWidth = 1.2
            ctx!.beginPath()
            ctx!.moveTo(x, y)
            ctx!.lineTo(x - meteor.vx * 0.18, y - meteor.vy * 0.18)
            ctx!.stroke()
          }
        }
      }
    }

    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      draw(now)
    }
    if (!reduce) raf = requestAnimationFrame(loop)
    const onVis = () => {
      cancelAnimationFrame(raf)
      raf = 0
      if (!document.hidden && !reduce) raf = requestAnimationFrame(loop)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])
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
