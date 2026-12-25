'use client'
// For planets and the Moon in the planner: how much the air smears the colours tonight, and how to record the video.
import { useEffect, useMemo, useState } from 'react'
import { CROPS, fmtAngle, rotationLimitSec, type SolarView } from '@/lib/astronomy/framing'
import type { OpticsReadout } from '@/lib/astronomy/optics'
import { clearAbove, colorBlur, fmtBytes, FPS, USB3_BYTES, videoPlan } from '@/lib/astronomy/planet-video'
import { useFeature } from '@/lib/sky-planner/features'
import { formatTime } from '@/lib/astronomy/time'
import { solarSunLimit } from '@/lib/astronomy/night-plan'
import { VIDEO } from '@/lib/sky-planner/session'
import type { Shots } from '@/lib/sky-planner/target-list'
import type { Hardware } from '@/lib/astronomy/types'
import type { AltitudeFn, NightCurve } from '@/lib/astronomy/visibility'
import { Choice, Fact, Note } from './FeatureSheet'

const LEVEL = { none: 'No corrector needed', slight: 'Slight color blur', strong: 'Strong color blur' } as const

export function PlanetVideo({ name, body, alt, curve, viewingTime, hardware, optics, tz, planned, onPlan, onAdvice }: { name: string; body: SolarView; alt: AltitudeFn; curve: NightCurve | null; viewingTime: Date; hardware: Hardware; optics: OpticsReadout; tz: string; /** these clips are on the visitor's list */ planned: boolean; /** put the clips on the list; missing when it is hidden */ onPlan?: (shots: Shots[]) => boolean; /** what the button to the next step takes along */ onAdvice: (shots: Shots[] | null) => void }) {
  const [said, setSaid] = useState<string | null>(null)
  const [pickedFps, setFps] = useState<number | null>(null)
  const [bytes, setBytes] = useState<1 | 2>(1)
  const showBlur = useFeature('color-blur')
  const showVideo = useFeature('planet-video')
  const now = alt(viewingTime)
  const blur = colorBlur(now, hardware.apertureMm)
  const sunLimit = solarSunLimit(body.body.toLowerCase()) ?? -6
  const up = useMemo(() => (curve ? curve.points.filter((p) => p.sunAlt <= sunLimit && !p.hidden) : []), [curve, sunLimit])
  const top = up.length ? up.reduce((a, b) => (b.alt > a.alt ? b : a)) : null
  const best = top ? colorBlur(top.alt, hardware.apertureMm) : null
  const limit = clearAbove(hardware.apertureMm)
  const imaging = optics.kind === 'imaging'
  // A planet covers a few dozen pixels, so nobody records the whole sensor: take the smallest crop with room around it.
  const diskPx = optics.kind === 'imaging' ? body.diameterArcsec / optics.scaleArcsecPerPx : 0
  const full = { w: hardware.sensorWidthPx, h: hardware.sensorHeightPx }
  const fit = body.body === 'Moon' ? undefined : [...CROPS].sort((a, b) => a[0] - b[0]).find(([w, h]) => h >= diskPx * 2.2 && w < full.w && h < full.h)
  const [width, height] = fit ?? [full.w, full.h]
  const fps = pickedFps ?? [...FPS].reverse().find((f) => f <= 100 && width * height * f <= USB3_BYTES) ?? FPS[0]
  const moon = body.body === 'Moon'
  const it = moon ? 'the Moon' : name
  const It = moon ? 'The Moon' : name
  const plan = imaging && showVideo ? videoPlan({ body: body.body, spinLimitSec: rotationLimitSec(body.body, body.diameterArcsec, optics.scaleArcsecPerPx), width, height, fps, bytesPerPixel: bytes }) : null
  const clips = plan ? plan.clips : 0
  const clipSec = plan ? plan.clipSec : 0
  useEffect(() => {
    onAdvice(clips ? [{ filter: VIDEO, sec: clipSec, count: clips }] : null)
    return () => onAdvice(null)
  }, [clips, clipSec, onAdvice])
  const smart = hardware.telescopeId?.startsWith('smart') ?? false
  const mono = hardware.cameraId?.startsWith('mono') ?? false
  const waits = blur && best && top && blur.level !== 'none' && top.alt > now + 5
  const blurOn = showBlur && hardware.apertureMm > 0
  if (!blurOn && !plan) return null
  return (
    <div className="grid gap-5 border-t border-[var(--sp-border)] p-4 sm:p-5 lg:grid-cols-2">
      {blurOn && (
        <section aria-labelledby="sp-blur-h">
          <h3 id="sp-blur-h" className="text-[14px] font-semibold">
            Color blur from the air
          </h3>
          {!blur ? (
            <p className="mt-1 text-[13px] text-pretty text-[var(--sp-text-2)]">{It} is {now < 0 ? 'below' : 'almost on'} the horizon at {formatTime(viewingTime, tz)}, so there is no color blur to show yet.{top && top.alt > 10 ? ` It is highest while the Sun is down at ${formatTime(top.t, tz)}, ${Math.round(top.alt)}° up.` : ''}</p>
          ) : (
            <>
              <p className="mt-1 text-[14px]">
                <strong style={{ color: blur.level === 'strong' ? 'var(--sp-warn)' : blur.level === 'none' ? 'var(--sp-good)' : undefined }}>{LEVEL[blur.level]}</strong> at {formatTime(viewingTime, tz)}, with {it} {Math.round(now)}° high.
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-3">
                <Fact label="Blue to red spread" value={fmtAngle(blur.arcsec / 3600)} note="the air bends blue more than red" />
                <Fact label="Finest detail you get" value={fmtAngle(blur.finest / 3600)} note={`with ${Math.round(hardware.apertureMm)} mm of aperture, in still air`} />
              </dl>
              <p className="mt-3 text-[13px] text-pretty text-[var(--sp-text-2)]">
                {blur.level === 'none'
                  ? 'The spread is smaller than the detail your telescope can show, so it costs you nothing.'
                  : waits
                    ? `First, wait: at ${formatTime(top!.t, tz)} it stands ${Math.round(top!.alt)}° high and the spread drops to ${fmtAngle(best!.arcsec / 3600)}. ${best!.level === 'none' ? 'Then you need no corrector.' : `An atmospheric dispersion corrector${imaging && !mono ? ', or aligning the red, green and blue layers after stacking,' : ''} still helps.`}`
                    : `This is about as high as it gets on this night. ${smart ? '' : 'An atmospheric dispersion corrector (ADC) puts the colors back together. '}${imaging ? (mono ? 'With single-color filters on your mono camera the effect is much smaller.' : 'Aligning the red, green and blue layers after stacking, for free, fixes part of it.') : 'A light yellow or orange filter also helps, for much less.'}`}
                {limit < 90 && blur.level !== 'none' ? ` With this telescope it stops mattering above about ${limit}°.` : ''}
              </p>
            </>
          )}
        </section>
      )}
      {plan && (
        <section aria-labelledby="sp-video-h">
          <h3 id="sp-video-h" className="text-[14px] font-semibold">
            Video plan
          </h3>
          <p className="mt-1 text-[14px]">
            Record{' '}
            <strong className="sp-num">
              {plan.clips} clips of {plan.clipSec >= 120 ? `${Math.round(plan.clipSec / 60)} minutes` : `${plan.clipSec} seconds`}
            </strong>
            , {fmtBytes(plan.totalBytes)} in all{fit ? `, using only the middle ${width} × ${height} pixels of your sensor` : ''}.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Choice label="Frames per second" value={fps} onChange={setFps} options={FPS.map((f) => [f, f === 30 ? '30 fps' : String(f)] as const)} />
            <Choice label="File depth" value={bytes} onChange={setBytes} options={[[1, '8-bit'], [2, '16-bit']]} />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Fact label="Frames per clip" value={plan.frames.toLocaleString('en-US')} note="keep the sharpest 10 to 25%" />
            <Fact label="One clip" value={fmtBytes(plan.clipBytes)} note={`${width} × ${height} pixels, raw`} />
            <Fact label="Longest exposure" value={`${plan.maxExposureMs.toFixed(plan.maxExposureMs < 10 ? 1 : 0)} ms`} note={`to reach ${fps} frames a second`} />
          </dl>
          <p className="mt-3 text-[13px] text-pretty text-[var(--sp-text-2)]">
            {plan.limit === 'spin' ? `${name} turns so fast that a longer clip would smear its detail by a pixel. ` : body.body === 'Moon' ? 'The Moon barely changes in a minute, and a short clip is quicker to stack. ' : `${name}’s spin sets no limit here; three minutes is a common choice. `}
            Several short clips beat one long one: the air changes from minute to minute, so check focus between them.
            {plan.bytesPerSec > USB3_BYTES ? ` This is ${fmtBytes(plan.bytesPerSec)} a second, more than most cameras and drives keep up with: record a smaller part of the sensor, or fewer frames.` : ''}
          </p>
          {onPlan && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <button type="button" className="sp-btn sp-btn-sm" disabled={planned} onClick={() => setSaid(onPlan([{ filter: VIDEO, sec: plan.clipSec, count: plan.clips }]) ? null : 'Your list is full. Remove a target to add this one.')}>
                {planned ? 'These videos are on your list' : 'Add these videos to my list'}
              </button>
              {said && <span role="status" className="text-[12.5px] text-[var(--sp-text-2)]">{said}</span>}
            </div>
          )}
          <div className="mt-2">
            <Note>A starting point, not a rule. 8-bit is enough for most planet videos, because stacking brings the smooth tones back.</Note>
          </div>
        </section>
      )}
    </div>
  )
}
