'use client'
// How many pictures cover the whole Moon or Sun with this camera, and where they go.
import { useId, useState } from 'react'
import { diskMosaic } from '@/lib/astronomy/disk-mosaic'
import { useFeature } from '@/lib/sky-planner/features'
import { fmtAngle } from '@/lib/astronomy/framing'
import { Choice, Note } from './FeatureSheet'

export function DiskMosaicPanel({ name, diameterDeg: d, frame, overlap: fixed }: { /** set where the overlap is already chosen elsewhere on the page */ overlap?: number; name: 'Sun' | 'Moon'; diameterDeg: number; frame: { w: number; h: number } }) {
  const [chosen, setOverlap] = useState(0.2)
  const overlap = fixed ?? chosen
  const shown = useFeature('moon-sun-mosaic')
  const id = useId()
  if (!shown) return null
  const m = diskMosaic(d, frame.w, frame.h, overlap)
  const one = m.panels.length === 1
  const many = m.panels.length === 0 || m.panels.length > 200
  const reach = one ? Math.max(d, frame.w, frame.h) : Math.max(d, ...m.panels.map((p) => 2 * (Math.abs(p.x) + frame.w / 2)), ...m.panels.map((p) => 2 * (Math.abs(p.y) + frame.h / 2)))
  const k = 200 / reach
  // Down one column and up the next: neighbours are shot close together, so shadows and air match.
  const order = [...m.panels].sort((a, b) => a.col - b.col || (a.col % 2 ? a.row - b.row : b.row - a.row))
  return (
    <section aria-labelledby={id} className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-panel-2)] p-4">
      <h3 id={id} className="text-[15px] font-semibold">
        The whole {name} with your camera
      </h3>
      <div className="mt-3 grid items-start gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
        {!many && (
          <svg viewBox="-104 -104 208 208" className="mx-auto w-full max-w-[200px]" role="img" aria-label={one ? `One picture covers the ${name}` : `${m.panels.length} panels over the ${name}`}>
            <circle r={(d / 2) * k} fill={name === 'Sun' ? '#f6b73c' : '#b9bfca'} />
            {order.map((p, i) => (
              <g key={i}>
                <rect x={(p.x - frame.w / 2) * k} y={(p.y - frame.h / 2) * k} width={frame.w * k} height={frame.h * k} fill="rgb(37 99 235 / 0.12)" stroke="#7aa5ff" strokeWidth="1" />
                {m.panels.length <= 48 && !one && (
                  <text x={p.x * k} y={p.y * k + 4} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#fff" stroke="#060913" strokeWidth="2.5" paintOrder="stroke">
                    {i + 1}
                  </text>
                )}
              </g>
            ))}
          </svg>
        )}
        <div className="space-y-3">
          <p className="text-[14px] text-pretty">
            {one ? (
              <>One picture is enough: the {name} spans {fmtAngle(d)} and your frame is {fmtAngle(frame.w)} × {fmtAngle(frame.h)}.</>
            ) : many ? (
              <>Your frame ({fmtAngle(frame.w)} × {fmtAngle(frame.h)}) is so small that the whole {name} takes more than 200 pictures. Use a shorter focal length, or pick out one feature.</>
            ) : (
              <>
                <strong className="sp-num">{m.panels.length} pictures</strong> cover it, {m.cols} across and {m.rows} down{m.cols * m.rows > m.panels.length ? '; the empty corners are left out' : ''}.
              </>
            )}
          </p>
          {!one && !many && fixed == null && <Choice label="Overlap" value={overlap} onChange={setOverlap} options={[[0.1, '10% overlap'], [0.2, '20%'], [0.3, '30%']]} />}
          {!one && <Note>Keep exposure and focus the same for every panel, and follow the numbers quickly: {name === 'Sun' ? 'details on the Sun change within minutes' : 'the shadows on the Moon move'}. More overlap makes joining easier when the mount drifts.</Note>}
        </div>
      </div>
    </section>
  )
}
