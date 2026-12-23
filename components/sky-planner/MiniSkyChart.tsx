// A small star chart of one patch of sky, drawn the way you see it facing it: north up, east left.
// Gnomonic projection about the centre, catalogue stars sized by brightness and tinted by colour.
import { useMemo } from 'react'
import { STARS } from '@/lib/astronomy/star-catalog'
import type { Poly } from '@/lib/astronomy/sky-index'

const D = Math.PI / 180

function tint(bv: number): string {
  if (bv < -0.1) return '#b9ccff'
  if (bv < 0.15) return '#e6ecff'
  if (bv < 0.45) return '#fbf8ef'
  if (bv < 0.8) return '#fff0cf'
  if (bv < 1.4) return '#ffd9a4'
  return '#ffbd86'
}

export function MiniSkyChart({
  ra,
  dec,
  fieldDeg,
  lines,
  ring,
  width = 440,
  height = 220,
  label,
}: {
  ra: number
  dec: number
  /** degrees shown across the longer side */
  fieldDeg: number
  lines: readonly Poly[]
  ring?: readonly [number, number] | null
  width?: number
  height?: number
  label: string
}) {
  const content = useMemo(() => {
    const a0 = ra * 15 * D
    const d0 = dec * D
    const sd0 = Math.sin(d0)
    const cd0 = Math.cos(d0)
    const half = Math.tan((Math.min(fieldDeg, 150) / 2) * D)
    const k = width / 2 / half
    const proj = (r: number, d: number): [number, number] | null => {
      const a = r * 15 * D
      const dd = d * D
      const cosc = sd0 * Math.sin(dd) + cd0 * Math.cos(dd) * Math.cos(a - a0)
      if (cosc < 0.15) return null
      const x = (Math.cos(dd) * Math.sin(a - a0)) / cosc
      const y = (cd0 * Math.sin(dd) - sd0 * Math.cos(dd) * Math.cos(a - a0)) / cosc
      // East (increasing RA) is to the left when facing the sky.
      return [width / 2 - x * k, height / 2 - y * k]
    }
    const inView = (p: [number, number] | null, m = 10): p is [number, number] => !!p && p[0] > -m && p[0] < width + m && p[1] > -m && p[1] < height + m
    const magLimit = fieldDeg > 60 ? 4.6 : fieldDeg > 25 ? 5.4 : 6.5
    const stars: { x: number; y: number; r: number; c: string }[] = []
    for (const s of STARS) {
      if (s.mag > magLimit) break
      const p = proj(s.ra, s.dec)
      if (!inView(p)) continue
      stars.push({ x: p[0], y: p[1], r: Math.max(0.6, (magLimit + 1.2 - s.mag) * (fieldDeg > 60 ? 0.62 : 0.55)), c: tint(s.bv) })
    }
    const paths: string[] = []
    for (const line of lines) {
      let d = ''
      let prev: [number, number] | null = null
      for (const [r, dd] of line) {
        const p = proj(r, dd)
        if (p) d += `${prev ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`
        prev = p
      }
      if (d) paths.push(d)
    }
    const ringP = ring ? proj(ring[0], ring[1]) : null
    return { stars, paths, ringP }
  }, [ra, dec, fieldDeg, lines, ring, width, height])

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="block size-full" role="img" aria-label={label} preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="sp-mini-bg" cx="50%" cy="45%" r="75%">
          <stop offset="0" stopColor="#0f1a33" />
          <stop offset="1" stopColor="#060913" />
        </radialGradient>
      </defs>
      <rect width={width} height={height} fill="url(#sp-mini-bg)" />
      <g stroke="rgba(120,160,240,0.55)" strokeWidth="1.1" fill="none" strokeLinecap="round" strokeLinejoin="round">
        {content.paths.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
      {content.stars.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={s.c} />
      ))}
      {content.ringP && <circle cx={content.ringP[0]} cy={content.ringP[1]} r="9" fill="none" stroke="#8cb2ff" strokeWidth="1.5" />}
      <g fill="rgba(150,170,210,0.6)" fontSize="10" fontFamily="var(--font-mono, monospace)">
        <text x={width / 2} y="13" textAnchor="middle">N</text>
        <text x="8" y={height / 2 + 3}>E</text>
      </g>
    </svg>
  )
}
