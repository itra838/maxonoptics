'use client'
// The polar scope picture: where the pole star belongs around the pole at a given moment.
import { useMemo, useState } from 'react'
import type { Observer } from 'astronomy-engine'
import { clockText, haText, polarView, scopeAngle } from '@/lib/astronomy/polar-align'
import { Choice, Fact, Note } from './FeatureSheet'

const R = 150
const D = Math.PI / 180

export function PolarScope({ time, obs }: { time: Date; obs: Observer }) {
  const [through, setThrough] = useState<'scope' | 'eye'>('scope')
  const [dial, setDial] = useState<12 | 24>(12)
  const south = obs.latitude < 0
  const fieldDeg = south ? 3.2 : 1.6
  const view = useMemo(() => polarView(time, obs, fieldDeg), [time, obs, fieldDeg])
  const turn = (a: number) => (through === 'scope' ? scopeAngle(a) : a)
  const at = (dist: number, angle: number): [number, number] => {
    const r = (dist / fieldDeg) * R
    return [r * Math.sin(turn(angle) * D), -r * Math.cos(turn(angle) * D)]
  }
  const [sx, sy] = at(view.star.dist, view.star.angle)
  const ring = (view.star.dist / fieldDeg) * R
  const seen = turn(view.star.angle)
  const pole = south ? 'south' : 'north'
  const low = view.poleAlt < 12

  return (
    <div className="grid gap-5 sm:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <svg viewBox="-172 -172 344 344" className="mx-auto block w-full max-w-[340px]" role="img" aria-label={`${view.star.name} belongs at ${clockText(seen)} on the clock face, ${Math.round(view.star.dist * 60)} arcminutes from the ${pole} pole.`}>
        <circle r={R} fill="#060913" stroke="var(--sp-border-strong)" strokeWidth="1.5" />
        {Array.from({ length: dial === 12 ? 60 : 72 }, (_, i) => {
          const n = dial === 12 ? 60 : 72
          const major = i % (dial === 12 ? 5 : 3) === 0
          const a = (i / n) * 360 * D
          const [c, s] = [Math.sin(a), -Math.cos(a)]
          return <line key={i} x1={c * (ring - (major ? 6 : 3))} y1={s * (ring - (major ? 6 : 3))} x2={c * (ring + (major ? 6 : 3))} y2={s * (ring + (major ? 6 : 3))} stroke="#5b76b5" strokeWidth={major ? 1.2 : 0.7} />
        })}
        <circle r={ring} fill="none" stroke="#5b76b5" />
        <path d={`M${-R} 0H${R}M0 ${-R}V${R}`} stroke="#33466f" strokeWidth="0.8" />
        {(dial === 12 ? [12, 3, 6, 9] : [0, 6, 12, 18]).map((n, i) => {
          // On a 24-hour dial 0 h is where the pole star stands at its highest, and the hours run with the sky.
          const a = dial === 12 ? i * 90 : turn((south ? 1 : -1) * n * 15)
          return (
            <text key={n} x={(R + 12) * Math.sin(a * D)} y={-(R + 12) * Math.cos(a * D) + 4} textAnchor="middle" fontSize="11" fill="var(--sp-text-3)">
              {n}
              {dial === 24 ? 'h' : ''}
            </text>
          )
        })}
        {view.field.map((s, i) => {
          const [x, y] = at(s.dist, s.angle)
          return <circle key={i} cx={x} cy={y} r={Math.max(0.8, 3.4 - s.mag * 0.35)} fill="#c9d6f5" opacity="0.8" />
        })}
        <circle r="2" fill="#5b76b5" />
        <line x1="0" y1="0" x2={sx} y2={sy} stroke="var(--sp-accent-hi)" strokeDasharray="3 3" />
        <circle cx={sx} cy={sy} r="8" fill="none" stroke="var(--sp-accent-hi)" strokeWidth="1.5" />
        <circle cx={sx} cy={sy} r="3.6" fill="#fff8e6" />
        <text x={sx + (sx > 60 ? -13 : 13)} y={sy + 4} textAnchor={sx > 60 ? 'end' : 'start'} fontSize="12" fontWeight="600" fill="#fff" stroke="#060913" strokeWidth="3" paintOrder="stroke">
          {view.star.name}
        </text>
      </svg>
      <div className="min-w-0 space-y-4">
        <p className="text-[14px] text-pretty">
          Turn your mount’s two adjusting knobs until {view.star.name} sits at <strong className="sp-num">{clockText(seen)}</strong> on the ring. The cross is then on the true {pole} pole.
        </p>
        <div className="flex flex-wrap gap-2">
          <Choice label="How you look" value={through} onChange={setThrough} options={[['scope', 'Polar scope'], ['eye', 'By eye']]} />
          <Choice label="Dial" value={dial} onChange={setDial} options={[[12, '12-hour dial'], [24, '24-hour dial']]} />
        </div>
        <dl className="grid grid-cols-2 gap-3">
          <Fact label="Clock position" value={clockText(seen)} note={through === 'scope' ? 'as the scope shows it, upside down' : 'as you see it with no optics'} />
          <Fact label="Hour angle" value={haText(view.hourAngle)} note="for a 24-hour dial or an app" />
          <Fact label="From the pole" value={`${(view.star.dist * 60).toFixed(1)}′`} note={south ? 'faint: magnitude 5.5' : 'about 1¼ times the width of the Moon'} />
          <Fact label="Pole’s height" value={`${view.poleAlt.toFixed(1)}°`} note={`set your mount’s latitude scale to this, facing true ${pole}`} />
        </dl>
        {low && <Note>So close to the equator the pole is almost on the horizon and hard to see. Drift alignment, or alignment with the camera, works better here.</Note>}
        <Note>
          Most polar scopes turn the view upside down. If yours shows an upright image, or your mount’s app does, choose By eye. The ring’s size differs between brands: match the clock position, and use your scope’s own ring for the distance.
          {south ? ' Sigma Octantis is hard to see from a city; use binoculars to find it first.' : ''} A compass points to magnetic {pole}, which can be many degrees from true {pole}.
        </Note>
      </div>
    </div>
  )
}
