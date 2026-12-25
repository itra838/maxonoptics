'use client'
// Bahtinov mask: three spikes, and how far the middle one misses the crossing.
import { useState } from 'react'
import { NumField } from '@/components/backfocus/fields'
import { readMaskText, type MaskSetup } from '@/lib/photo-check/advice'
import { ask } from '@/lib/photo-check/client'
import type { MaskReading, Spike } from '@/lib/photo-check/focus'
import { StarPicker, useStar } from './StarPhotoPicker'
import { nx } from './parts'

const RAD = Math.PI / 180
function SpikeLine({ s, r, middle }: { s: Spike; r: number; middle?: boolean }) {
  const c = Math.cos(s.angle * RAD), n = Math.sin(s.angle * RAD), x = c * s.offset, y = n * s.offset, l = 1.5 * r
  return <line x1={x - n * l} y1={y + c * l} x2={x + n * l} y2={y - c * l} stroke={middle ? '#f5c04e' : '#8fb2ff'} strokeWidth={middle ? 2 : 1.4} vectorEffect="non-scaling-stroke" />
}

export function MaskTab() {
  const star = useStar<MaskReading | null>((file, at) => ask('mask', { file, at }))
  const [typed, setTyped] = useState<Partial<MaskSetup>>({})
  // The reading of the photo opened before this one, to show whether the last turn helped.
  const [tries, setTries] = useState<{ nr: number; offset: number }[]>([])
  const { got } = star
  const m = got?.reading ?? null
  const now = tries.at(-1)
  if (got && m && (now?.nr !== got.nr || now.offset !== m.offset)) setTries([...tries.filter((t) => t.nr !== got.nr).slice(-1), { nr: got.nr, offset: m.offset }])
  const before = got && tries.length > 1 && tries.at(-1)!.nr === got.nr ? tries.at(-2)! : null
  const f = got?.photo.facts
  const setup: MaskSetup = { pixelUm: f?.pixelUm ?? null, focalMm: f?.focalMm ?? null, apertureMm: f?.apertureMm ?? null, ...typed }
  const v = m && readMaskText(m, setup)
  const crossed = m && before && Math.sign(before.offset) !== Math.sign(m.offset) && Math.abs(m.offset) > 0.5
  const set = (k: keyof MaskSetup) => (n: number | undefined) => setTyped((t) => ({ ...t, [k]: n ?? null }))
  return (
    <div className="bf-work pc-work">
      <div>
        <StarPicker star={star} label="Open a mask photo" example="focus-mask.fits.fz" help="Put a Bahtinov mask on the telescope, point at one bright star and take a short photo, so that the spikes are clear."
          overlay={(g) => g.reading && <>{g.reading.spikes.map((s, i) => <SpikeLine key={i} s={s} r={g.view.r} middle={i === 1} />)}</>} />
        <div className="ph-fields">
          <NumField showLabel="Pixel size" label="Pixel size" unit="µm" min={0.5} max={100} value={setup.pixelUm} onChange={set('pixelUm')} />
          <NumField showLabel="Focal length" label="Focal length" min={5} max={20000} value={setup.focalMm} onChange={set('focalMm')} />
          <NumField showLabel="Opening" label="Opening" min={2} max={3000} value={setup.apertureMm} onChange={set('apertureMm')} />
        </div>
        <p className="bf-help">Optional. With these the tool can say how far the focuser is off. Files from camera programs often fill them in.</p>
      </div>
      <div className="bf-readout" role="status">
        <h3 className="pc-over">Focus</h3>
        {!got ? <p className="ph-verdict">Open a photo to begin</p> : !v ? (
          <>
            <p className="ph-verdict">No three spikes found</p>
            <p className="bf-headline">The star should show an X with a line through its middle. Use a brighter star or a longer exposure, and get roughly in focus first.</p>
          </>
        ) : (
          <>
            <p className="ph-verdict">{v.headline}</p>
            <p className="bf-headline">{v.text}</p>
            <dl className="bf-sum">
              <div><dt>Middle spike misses by</dt><dd>{nx(Math.abs(m!.offset), 1)} px</dd></div>
              {before && <div><dt>Photo before</dt><dd>{nx(Math.abs(before.offset), 1)} px</dd></div>}
              {v.travel !== null && v.state === 'off' && <div><dt>Focuser travel, roughly</dt><dd>{nx(v.travel / 1000, 2)} mm</dd></div>}
              {v.depth !== null && <div><dt>In focus within</dt><dd>±{nx(v.depth / 1000, 3)} mm</dd></div>}
            </dl>
            {crossed ? <p className="bf-help">The spike changed sides, so you went past focus. Turn back a little.</p>
              : before && v.state === 'off' && Math.abs(Math.abs(m!.offset) - Math.abs(before.offset)) > 0.3 && <p className="bf-help">{Math.abs(m!.offset) < Math.abs(before.offset) ? 'Closer than the photo before. Keep going that way.' : 'Further off than the photo before. Turn the other way.'}</p>}
          </>
        )}
      </div>
    </div>
  )
}
