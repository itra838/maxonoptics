'use client'
import { Crosshair, Frame, Info, ListChecks, ListPlus } from 'lucide-react'
import { displayId, TYPE_LABEL } from '@/lib/astronomy/catalog'
import { moonTooBig } from '@/lib/astronomy/framing'
import { fieldOfView, type OpticsReadout } from '@/lib/astronomy/optics'
import type { ScoredTarget } from '@/lib/astronomy/scoring'
import { CONSTELLATION_FACTS } from '@/lib/astronomy/sky-index'
import { formatTime, nightWord } from '@/lib/astronomy/time'
import { effectiveMag, eyeShows } from '@/lib/astronomy/reach'
import type { Hardware, SkyVariables } from '@/lib/astronomy/types'
import { targetTerms } from '@/lib/sky-planner/explain'
import { Terms } from './Terms'

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="sp-label truncate">{label}</dt>
      <dd className="sp-num mt-0.5 truncate text-[15px] font-medium">{value}</dd>
      {note && <dd className="text-[11px] sm:truncate text-[var(--sp-text-3)]">{note}</dd>}
    </div>
  )
}

const fmtDeg = (d: number) => (d >= 1 ? `${d.toFixed(1)}°` : `${Math.round(d * 60)}′`)

function fmtSize(arcmin: number): string {
  return arcmin >= 60 ? `${(arcmin / 60).toFixed(1)}°` : arcmin >= 1 ? `${arcmin.toFixed(arcmin < 10 ? 1 : 0)}′` : `${(arcmin * 60).toFixed(arcmin * 60 < 10 ? 1 : 0)}″`
}

export function TargetDetail({
  target,
  optics,
  hardware,
  variables,
  tz,
  night,
  onCenter,
  onAbout,
  onPlan,
  listed,
  onList,
}: {
  target: ScoredTarget | null
  optics: OpticsReadout
  hardware: Hardware
  variables: SkyVariables
  tz: string
  /** when the planned night gets dark */
  night: Date
  onCenter: () => void
  onAbout: () => void
  onPlan: () => void
  /** already on the visitor's list */
  listed: boolean
  /** add it, or open the list when it is there */
  /** missing when the visitor hid the list */
  onList?: () => void
}) {
  if (!target) {
    return (
      <section className="sp-panel p-4 text-[13px] text-[var(--sp-text-2)]">Tap any object in the sky, or pick one from the list, to see framing and optics for it.</section>
    )
  }
  const fov = fieldOfView(optics)
  // Along the camera's long side, the way the framing view starts, so both show the same number.
  const [maj, min] = [target.sizeArcmin[0] / 60, target.sizeArcmin[1] / 60]
  const fill = (optics.kind === 'imaging' ? Math.max(maj / Math.max(fov.w, fov.h), min / Math.min(fov.w, fov.h)) : maj / Math.min(fov.w, fov.h)) * 100
  const solar = target.type === 'planet' || target.type === 'moon'
  // A long telescope can truly be too narrow for the whole Moon: say so, so the sky view doesn't look wrong.
  const tooBig =
    target.type === 'moon' && optics.kind !== 'naked-eye'
      ? moonTooBig(target.sizeArcmin[0] * 60, { ...fov, circular: optics.kind === 'visual', focalMm: hardware.focalLengthMm }, hardware.eyepieceFocalMm)
      : null
  return (
    <section aria-labelledby="sp-detail-h" className="sp-panel p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="sp-detail-h" className="text-[18px] sm:truncate font-semibold tracking-[-0.01em]">
            {target.name}
          </h2>
          <p className="text-[13px] text-pretty text-[var(--sp-text-2)]">
            {target.type === 'moon' ? 'Earth’s satellite' : (target.label ?? TYPE_LABEL[target.type])}
            {target.constellation ? ` in ${CONSTELLATION_FACTS.get(target.constellation)?.name ?? target.constellation}` : ''}
            {!solar && target.name !== displayId(target.id) ? ` · ${displayId(target.id)}` : ''}
          </p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <button type="button" className="sp-btn sp-btn-sm sp-btn-primary" onClick={onPlan} data-tour="plan">
            <Frame className="size-3.5" aria-hidden />
            Plan
          </button>
          {onList && <button type="button" className="sp-btn sp-btn-icon" onClick={onList} aria-label={listed ? 'On my list: open it' : 'Add to my list'} title={listed ? 'On my list' : 'Add to my list'} style={listed ? { borderColor: 'var(--sp-accent)' } : undefined}>
            {listed ? <ListChecks className="size-3.5" aria-hidden /> : <ListPlus className="size-3.5" aria-hidden />}
          </button>}
          <button type="button" className="sp-btn sp-btn-icon" onClick={onAbout} aria-label="About this object" title="About">
            <Info className="size-3.5" aria-hidden />
          </button>
          <button type="button" className="sp-btn sp-btn-icon" onClick={onCenter} disabled={target.altNow < -5} aria-label="Center in the sky view" title="Center in sky">
            <Crosshair className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-x-3 gap-y-3">
        <Stat label="Altitude now" value={`${Math.round(target.altNow)}°`} note={`Az ${Math.round(target.azNow)}°`} />
        <Stat label={nightWord(night, tz) === 'tonight' ? 'Best tonight' : 'Best that night'} value={target.maxAlt > 0 ? formatTime(target.bestTime, tz) : '—'} note={target.maxAlt > 0 ? `peaks ${Math.round(target.maxAlt)}°` : 'not up while dark'} />
        <Stat label="Score" value={`${target.score}/100`} note={target.type === 'moon' ? undefined : `Moon ${Math.round(target.moonSepDeg)}° away`} />
        <Stat label="Magnitude" value={target.magKnown === false ? 'n/a' : target.mag.toFixed(1).replace('-', '−')} />
        <Stat label="Size" value={target.sizeKnown === false ? 'n/a' : fmtSize(target.sizeArcmin[0])} />
        <Stat label="Above 30°" value={`${target.hoursUp.toFixed(1)} h`} />
      </dl>

      {target.reasons.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {target.reasons.map((r) => (
            <li key={r} className="rounded-full border border-[var(--sp-border)] px-2 py-0.5 text-[12px] text-[var(--sp-text-2)]">
              {r}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 border-t border-[var(--sp-border)] pt-3">
        <h3 className="sp-label mb-2">
          {optics.kind === 'imaging' ? 'Imaging scale & framing' : optics.kind === 'visual' ? 'Eyepiece view' : 'Naked-eye view'}
        </h3>
        <dl className="grid grid-cols-3 gap-x-3 gap-y-3">
          {optics.kind === 'imaging' && (
            <>
              <Stat
                label="Image scale"
                value={`${optics.scaleArcsecPerPx.toFixed(2)}″/px`}
                note={optics.sampling === 'well-sampled' ? 'Well sampled' : optics.sampling === 'oversampled' ? 'Oversampled' : 'Undersampled'}
              />
              <Stat label="Field" value={`${fmtDeg(optics.fovWidthDeg)}×${fmtDeg(optics.fovHeightDeg)}`} note={`f/${optics.focalRatio.toFixed(1)}`} />
              <Stat label="Target fills" value={target.sizeKnown === false ? 'n/a' : `${fill < 1 ? fill.toFixed(1) : Math.round(fill)}%`} note={target.sizeKnown === false ? 'size not listed' : fill > 100 ? 'Bigger than the frame' : fill < 10 ? 'Small in frame' : 'of frame'} />
            </>
          )}
          {optics.kind === 'visual' && (
            <>
              <Stat label="Magnification" value={`${Math.round(optics.magnification)}×`} note={`max useful ${Math.round(optics.maxUsefulMag)}×`} />
              <Stat label="Exit pupil" value={`${optics.exitPupilMm.toFixed(1)} mm`} note={optics.exitPupilMm > 7 ? 'Wider than your pupil' : optics.exitPupilMm < 0.7 ? 'Dim, very high power' : undefined} />
              <Stat label="True field" value={`${optics.trueFovDeg.toFixed(2)}°`} note={target.type === 'planet' || target.sizeKnown === false ? undefined : fill > 100 ? 'object overflows' : `object fills ${Math.round(fill)}%`} />
              <Stat label="Dawes limit" value={`${optics.dawesArcsec.toFixed(2)}″`} />
              <Stat label="Reach" value={`mag ${optics.limitingMag.toFixed(1)}`} note="dark-sky limit" />
            </>
          )}
          {optics.kind === 'naked-eye' && (
            <>
              <Stat label="Field" value="~100°" />
              <Stat label="Reach" value={`mag ${optics.limitingMag.toFixed(1)}`} note="dark site" />
              <Stat label="Visible?" value={eyeShows(target, optics, 0, variables, 0).share > 0 ? 'Yes' : effectiveMag(target) <= 6.3 ? 'Dark sky' : 'Needs optics'} />
            </>
          )}
        </dl>
        {tooBig && <p className="mt-3 text-[12.5px] text-pretty text-[var(--sp-text-2)]">{tooBig}</p>}
        <Terms items={targetTerms(optics)} />
      </div>
    </section>
  )
}
