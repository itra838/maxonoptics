'use client'
// How bright the sky was, worked out from the background of one night photo.
import { useState } from 'react'
import { NumField, Select } from '@/components/backfocus/fields'
import { bortle } from '@/lib/photo-check/advice'
import { BANDS, readSky, type Band } from '@/lib/photo-check/camera'
import { useCameras } from '@/lib/photo-check/cameras'
import type { Report } from '@/lib/photo-check/report'
import { nx } from './parts'

type Field = 'ePerAdu' | 'offsetAdu' | 'exposureSec' | 'pixelUm' | 'focalMm' | 'apertureMm'
const FIELDS: { id: Field; label: string; unit: string; max: number; min?: number }[] = [
  { id: 'ePerAdu', label: 'Gain, electrons per count', unit: 'e⁻', max: 100000, min: 0.0001 },
  { id: 'offsetAdu', label: 'Offset, counts without light', unit: '', max: 60000 },
  { id: 'exposureSec', label: 'Exposure', unit: 's', max: 36000, min: 0.001 },
  { id: 'pixelUm', label: 'Pixel size', unit: 'µm', max: 100, min: 0.5 },
  { id: 'focalMm', label: 'Focal length', unit: 'mm', max: 20000, min: 5 },
  { id: 'apertureMm', label: 'Opening', unit: 'mm', max: 3000, min: 2 },
]

export function SkySection({ report: r }: { report: Report }) {
  const cameras = useCameras()
  const f = r.facts
  const [typed, setTyped] = useState<Partial<Record<Field, number | null>>>({})
  const [band, setBand] = useState<Band>(r.color ? 'color' : 'lum')
  // Only an unprocessed night photo still knows how much light there was.
  if (r.format === 'PNG' || r.format === 'JPG' || r.white === 1 || (f.kind && f.kind !== 'light') || r.stars.fwhm === null) return null
  const tested = cameras.find((c) => f.camera && c.camera.toLowerCase() === f.camera.toLowerCase() && (c.gain === null || f.gain === null || c.gain === f.gain))
  const known: Record<Field, number | null> = { ePerAdu: tested?.ePerAdu ?? f.ePerAdu, offsetAdu: tested ? Math.round(tested.offsetAdu * 10) / 10 : null, exposureSec: f.exposureSec, pixelUm: f.pixelUm, focalMm: f.focalMm, apertureMm: f.apertureMm }
  const value = (id: Field) => (id in typed ? (typed[id] ?? null) : known[id])
  const v = Object.fromEntries(FIELDS.map((x) => [x.id, value(x.id)])) as Record<Field, number | null>
  const missing = FIELDS.filter((x) => v[x.id] === null)
  const sky = missing.length ? null : readSky(r.skyLevel, { ...(v as Record<Field, number>), band })
  // Such a filter lets only part of the light through, so the sky looks darker than it was.
  const narrow = f.filter && !/^(l|lum.*|clear|none|no ?filter|uv.*|ir.*|empty)$/i.test(f.filter) ? f.filter : null
  return (
    <section className="pc-section" aria-labelledby="sky-h">
      <div className="bf-section-head"><h2 id="sky-h">How bright the sky was</h2></div>
      <div className="bf-work pc-work ph-sky">
        <div>
          <p className="ph-lead">The background between the stars is the sky itself. With your camera’s numbers it becomes a sky brightness you can compare between places and nights.</p>
          <div className="ph-fields">
            {FIELDS.map((x) => <NumField key={x.id} showLabel={x.label} label={x.label} unit={x.unit} min={x.min ?? 0} max={x.max} value={v[x.id] === null ? undefined : Number(v[x.id]!.toPrecision(6))} onChange={(n) => setTyped((t) => ({ ...t, [x.id]: n ?? null }))} />)}
          </div>
          <div className="ph-band"><Select showLabel label="What the light went through" value={band} onChange={(b) => setBand(b as Band)}>{(Object.keys(BANDS) as Band[]).map((b) => <option key={b} value={b}>{BANDS[b].label}</option>)}</Select></div>
          <p className="bf-help">{tested ? `Gain and offset come from your camera test of ${tested.tested}.` : 'The Camera test gives you gain and offset. The offset is also the average of a photo with the cap on and the shortest exposure.'} Light pollution and narrowband filters make the sky look darker than it was.</p>
        </div>
        <div className="bf-readout">
          <h3 className="pc-over">Sky brightness, rough</h3>
          <p className="bf-delta" data-unknown={!sky || undefined}>{sky ? <>{nx(sky.mag, 1)}<span> mag/arcsec²</span></> : 'Not yet'}</p>
          <p className="bf-headline">{sky && narrow ? `The file names the filter ${narrow}. A filter like that hides part of the sky’s light, so the real sky was brighter than this. Use a photo without one.` : sky ? `Around Bortle ${bortle(sky.mag)}. A higher number is a darker sky. The Moon and thin cloud count too.` : missing.length ? `Still needed: ${missing.map((m) => m.label.split(',')[0].toLowerCase()).join(', ')}.` : 'The background is not above the offset you gave, so check that number.'}</p>
          {sky && <p className="bf-help">It can be off by half a magnitude, because the light your telescope and camera lose is assumed, not measured.</p>}
        </div>
      </div>
    </section>
  )
}
