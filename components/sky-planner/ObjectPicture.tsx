'use client'
// The picture at the top of an object's card, so that it is never empty. Best first: a photo from its
// Wikipedia article, then a sky-survey photo aimed at the object, and if neither loads, a drawing of
// its kind that says it is a drawing.
import { useState } from 'react'
import Image from 'next/image'
import type { ObjectInfo } from '@/app/api/object-info/route'
import { TYPE_LABEL } from '@/lib/astronomy/catalog'
import { cutout, cutoutField } from '@/lib/astronomy/object-photo'
import type { ScoredTarget } from '@/lib/astronomy/scoring'

const W = 640
const H = 400

/** Pairs too bright for any survey photo, drawn from their measured brightness, colour, gap and direction. */
const PAIR: Record<string, { gapArcsec: number; pa: number; a: { mag: number; color: string }; b: { mag: number; color: string } }> = {
  Albireo: { gapArcsec: 35, pa: 54, a: { mag: 3.1, color: '#ffc873' }, b: { mag: 5.1, color: '#8fb4ff' } },
}

/** Kinds that are easy to miss among the stars around them, so a ring always points them out. */
const RINGED = new Set(['open-cluster', 'double-star', 'dark-nebula', 'star-cloud', 'nebula', 'reflection'])

export function ObjectPicture({ target, wiki, loading }: { target: ScoredTarget; wiki: ObjectInfo['image'] | null; loading: boolean }) {
  const [wikiFailed, setWikiFailed] = useState(false)
  const [survey, setSurvey] = useState<'loading' | 'ready' | 'failed'>('loading')

  if (wiki && !wikiFailed)
    return <Image src={wiki.src} alt={`${target.name}, from Wikipedia`} fill sizes="440px" className="object-cover" priority onError={() => setWikiFailed(true)} />
  if (loading) return <div className="sp-skeleton absolute inset-0" />

  const pair = PAIR[target.id]
  if (pair || survey === 'failed' || target.ra == null || target.dec == null) return <Drawing target={target} />

  const size = target.sizeArcmin[0] / 60
  // Glowing clouds burn out in the survey: take in more of the dark sky around them, to show their shape.
  const glowing = (target.type === 'emission' || target.type === 'nebula') && size < 0.3
  const aim = glowing ? size * 2 : size
  const shot = cutout(target.ra, target.dec, aim, target.type, target.mag, [W, H])
  // Ellipse in picture pixels: north is up and east left, so a position angle turns anticlockwise.
  const px = H / cutoutField(aim)
  const maj = Math.max(36, size * px)
  const min = target.pa == null ? maj : Math.max(28, (target.sizeArcmin[1] / 60) * px)
  // A bright little nebula burns in far wider than it is, so a ring would sit inside the glow.
  const blot = target.type === 'planetary' && target.mag < 10.7
  const ring = !blot && (glowing || RINGED.has(target.type) || target.sizeKnown === false || size * px < H * 0.3)
  return (
    <>
      {survey === 'loading' && <div className="sp-skeleton absolute inset-0" />}
      <Image
        src={shot.url}
        alt={`${target.name}, from a photographic survey of the sky`}
        fill
        unoptimized
        priority
        className={`object-cover transition-opacity duration-200 ${survey === 'ready' ? '' : 'opacity-0'}`}
        onLoad={() => setSurvey('ready')}
        onError={() => setSurvey('failed')}
      />
      {survey === 'ready' && ring && (
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" aria-hidden>
          <g transform={`translate(${W / 2} ${H / 2}) rotate(${-(90 + (target.pa ?? 0))})`} fill="none">
            <ellipse rx={maj / 2 + 6} ry={min / 2 + 6} stroke="rgba(4,7,16,0.6)" strokeWidth="4" />
            <ellipse rx={maj / 2 + 6} ry={min / 2 + 6} stroke="#8cb2ff" strokeWidth="1.6" />
          </g>
        </svg>
      )}
      {survey === 'ready' && (
        <p className="absolute inset-x-0 bottom-0 bg-black/60 px-3 py-1 text-[10px] leading-snug text-[#cfd9ee]">Photo: {shot.credit}</p>
      )}
    </>
  )
}

function Drawing({ target }: { target: ScoredTarget }) {
  const pair = PAIR[target.id]
  const kind = TYPE_LABEL[target.type] ?? 'Object'
  return (
    <div className="absolute inset-0 bg-[#050811]">
      <svg viewBox="-160 -100 320 200" className="size-full" role="img" aria-label={`Drawing of ${pair ? target.name : `a typical ${kind.toLowerCase()}`}`}>
        <defs>
          <radialGradient id="sp-draw-warm">
            <stop offset="0" stopColor="#fff3da" />
            <stop offset="0.25" stopColor="#ffe2b0" stopOpacity="0.7" />
            <stop offset="1" stopColor="#ffd9a0" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="sp-draw-red">
            <stop offset="0" stopColor="#ffb3b3" stopOpacity="0.9" />
            <stop offset="0.5" stopColor="#e06a7a" stopOpacity="0.45" />
            <stop offset="1" stopColor="#c04a68" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="sp-draw-blue">
            <stop offset="0" stopColor="#dbe7ff" stopOpacity="0.95" />
            <stop offset="0.5" stopColor="#7ba2f5" stopOpacity="0.45" />
            <stop offset="1" stopColor="#5b82e0" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g transform="translate(0 14)">{pair ? <Pair pair={pair} /> : <Shape type={target.type} />}</g>
      </svg>
      <p className="absolute inset-x-0 bottom-0 bg-black/60 px-3 py-1 text-[10px] leading-snug text-[#cfd9ee]">
        {pair ? `Drawing, not a photo, with the real colors, gap (${pair.gapArcsec}″) and direction` : `Drawing of a typical ${kind.toLowerCase()}, not a photo. The sky photo didn’t load.`}
      </p>
    </div>
  )
}

function Pair({ pair: { gapArcsec, pa, a, b } }: { pair: (typeof PAIR)[string] }) {
  // North up, east left; the fainter star lies `pa` degrees from north through east.
  const gap = Math.min(80, gapArcsec * 2)
  const x = (-Math.sin((pa * Math.PI) / 180) * gap) / 2
  const y = (-Math.cos((pa * Math.PI) / 180) * gap) / 2
  const star = (sx: number, sy: number, s: { mag: number; color: string }) => {
    const r = 11 - s.mag * 1.1
    return (
      <g transform={`translate(${sx} ${sy})`}>
        <circle r={r * 2.6} fill={s.color} opacity="0.12" />
        <circle r={r * 1.6} fill={s.color} opacity="0.25" />
        <circle r={r} fill={s.color} />
        <circle r={r * 0.5} fill="#fff" opacity="0.8" />
      </g>
    )
  }
  return (
    <>
      {star(-x, -y, a)}
      {star(x, y, b)}
    </>
  )
}

/** Scattered dots that look the same every time. */
const DOTS = Array.from({ length: 90 }, (_, i) => {
  const a = i * 2.39996
  const r = Math.sqrt((i + 0.5) / 90)
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, s: 0.8 + ((i * 7) % 5) * 0.4, r }
})

function Shape({ type }: { type: ScoredTarget['type'] }) {
  if (type === 'galaxy')
    return (
      <g transform="rotate(-28)">
        <ellipse rx="92" ry="34" fill="url(#sp-draw-blue)" opacity="0.7" />
        <ellipse rx="42" ry="20" fill="url(#sp-draw-warm)" />
      </g>
    )
  if (type === 'open-cluster' || type === 'star-cloud') return DOTS.filter((_, i) => i % 3 === 0).map((d, i) => <circle key={i} cx={d.x * 78} cy={d.y * 58} r={d.s * 1.4} fill={i % 5 ? '#dbe6ff' : '#ffd9a4'} />)
  if (type === 'globular')
    return (
      <>
        <circle r="56" fill="url(#sp-draw-warm)" />
        {DOTS.map((d, i) => (
          <circle key={i} cx={d.x * d.r * 70} cy={d.y * d.r * 70} r={d.s * 0.8} fill="#fff0d2" />
        ))}
      </>
    )
  if (type === 'planetary')
    return (
      <>
        <circle r="40" fill="none" stroke="#7fe0dc" strokeWidth="18" opacity="0.35" />
        <circle r="38" fill="#5fc9d4" opacity="0.25" stroke="#a5f0ea" strokeWidth="6" />
        <circle r="2.4" fill="#fff" />
      </>
    )
  if (type === 'double-star')
    return (
      <>
        <circle cx="-16" r="22" fill="url(#sp-draw-warm)" />
        <circle cx="18" cy="-8" r="16" fill="url(#sp-draw-blue)" />
      </>
    )
  if (type === 'dark-nebula')
    return (
      <>
        {DOTS.map((d, i) => (
          <circle key={i} cx={d.x * 150} cy={d.y * 90} r={d.s} fill="#dbe6ff" opacity={d.r < 0.45 ? 0 : 0.8} />
        ))}
        <ellipse rx="70" ry="42" fill="#000" opacity="0.7" />
      </>
    )
  return (
    <>
      <ellipse rx="86" ry="56" fill={type === 'reflection' ? 'url(#sp-draw-blue)' : 'url(#sp-draw-red)'} />
      <ellipse cx="22" cy="-12" rx="48" ry="32" fill={type === 'reflection' ? 'url(#sp-draw-blue)' : 'url(#sp-draw-red)'} />
    </>
  )
}
