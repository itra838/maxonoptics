'use client'
// A star far out of focus: is the dark middle in the middle?
import { useState } from 'react'
import { Choice } from '@/components/backfocus/fields'
import { useCatalogue } from '@/components/store/client'
import { Suggestions } from '@/components/suite/Suggestions'
import { RING_PROBLEMS, readRingText, type Mirrors } from '@/lib/photo-check/advice'
import { ask } from '@/lib/photo-check/client'
import type { Circle, RingProblem, RingReading } from '@/lib/photo-check/mirrors'
import { OFF_PERCENT, suggestPhoto } from '@/lib/suggest/photo'
import { StarPicker, useStar } from './StarPhotoPicker'
import { nx } from './parts'

function Ring({ c, r, color }: { c: Circle; r: number; color: string }) {
  // The circles are measured from the corner of the cut-out, the drawing from its middle.
  const k = r / 40, x = c.x - r, y = c.y - r
  return (
    <g stroke={color} fill="none" strokeWidth={1.8}>
      <circle cx={x} cy={y} r={c.r} vectorEffect="non-scaling-stroke" />
      <path d={`M${x - k} ${y}h${2 * k}M${x} ${y - k}v${2 * k}`} vectorEffect="non-scaling-stroke" />
    </g>
  )
}

export function MirrorTab() {
  const star = useStar<RingReading | RingProblem>((file, at) => ask('ring', { file, at }))
  const [kind, setKind] = useState<Mirrors>('sct')
  const { got } = star
  const r = got && typeof got.reading === 'object' ? got.reading : null
  const v = r && readRingText(r, kind)
  const gap = r && got && !got.example && kind === 'newtonian' && r.offPercent >= OFF_PERCENT ? { kind: 'mirrors' as const, offPercent: r.offPercent } : null
  const items = useCatalogue(gap !== null)
  return (
    <>
      <div className="bf-work pc-work">
        <div>
          <StarPicker star={star} label="Open a star photo" example="mirrors.fits.fz" help="For telescopes with mirrors. Center a bright star, turn the focuser until it is a large ring with a dark middle, and take a short photo."
            overlay={(g) => typeof g.reading === 'object' && <><Ring c={g.reading.outer} r={g.view.r} color="#8fb2ff" /><Ring c={g.reading.inner} r={g.view.r} color="#f5c04e" /></>} />
          <div className="ph-band">
            <Choice legend="Your telescope" value={kind} onChange={setKind} options={[{ value: 'sct', label: 'Schmidt-Cassegrain' }, { value: 'newtonian', label: 'Newtonian' }, { value: 'other', label: 'Another with mirrors' }]} />
          </div>
        </div>
        <div className="bf-readout" role="status">
          <h3 className="pc-over">Mirror alignment</h3>
          {!got ? <p className="ph-verdict">Open a photo to begin</p> : !r ? (
            <><p className="ph-verdict">Not readable</p><p className="bf-headline">{RING_PROBLEMS[got.reading as RingProblem]}</p></>
          ) : (
            <>
              <p className="ph-verdict">{v!.headline}</p>
              <p className="bf-headline">{v!.text}</p>
              <dl className="bf-sum">
                <div><dt>Dark middle off center</dt><dd>{nx(r.offPercent, 1)}%</dd></div>
                <div><dt>Ring</dt><dd>{nx(2 * r.outer.r, 0)} px wide</dd></div>
              </dl>
              <p className="bf-help">Photograph the star in the middle of the picture. Near the edge a well-aligned telescope looks off too.</p>
            </>
          )}
        </div>
      </div>
      {gap && items && <Suggestions newTab list={suggestPhoto(gap, items)} />}
    </>
  )
}
