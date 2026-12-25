'use client'
// The Sun by day: when it is up, how it fits your gear, and how many panels cover it. The warning is always first.
import { useMemo } from 'react'
import { TriangleAlert } from 'lucide-react'
import type { Observer } from 'astronomy-engine'
import { bodyAltAz } from '@/lib/astronomy/ephemeris'
import { fmtAngle } from '@/lib/astronomy/framing'
import type { OpticsReadout } from '@/lib/astronomy/optics'
import { compassText } from '@/lib/astronomy/star-hop'
import { nextSolarEclipse, sunDay, sunDiameterArcsec } from '@/lib/astronomy/sun-day'
import { formatDate, formatTime } from '@/lib/astronomy/time'
import type { Hardware } from '@/lib/astronomy/types'
import { useCatalogue } from '@/components/store/client'
import { Suggestions } from '@/components/suite/Suggestions'
import { suggestSun } from '@/lib/suggest/sun'
import { DiskMosaicPanel } from './DiskMosaicPanel'
import { Fact, Note } from './FeatureSheet'

export function SunWarning() {
  return (
    <div role="note" className="flex gap-3 rounded-xl border border-[color-mix(in_srgb,var(--sp-warn)_55%,transparent)] bg-[color-mix(in_srgb,var(--sp-warn)_10%,transparent)] p-3.5">
      <TriangleAlert className="mt-0.5 size-5 shrink-0 text-[var(--sp-warn)]" aria-hidden />
      <div className="text-[13.5px] text-pretty">
        <p className="font-semibold">Never look at the Sun without certified eclipse glasses, and never point a telescope, binoculars or a camera at it without a certified solar filter over the front.</p>
        <p className="mt-1 text-[var(--sp-text-2)]">One look can blind you for good, and a camera burns out in seconds. Check the filter for holes and fix it so wind can’t lift it. Cap the finder or take it off. Never use a filter that screws into an eyepiece, and never leave the telescope alone.</p>
      </div>
    </div>
  )
}

export function SunDay({ now, obs, optics, hardware, tz }: { now: Date; obs: Observer; optics: OpticsReadout; hardware: Hardware; tz: string }) {
  const items = useCatalogue(true)
  const help = useMemo(() => suggestSun(hardware, items ?? []), [hardware, items])
  const minute = Math.floor(now.getTime() / 60000) * 60000
  const { sun, size, pos } = useMemo(() => {
    const t = new Date(minute)
    return { sun: sunDay(t, obs), size: sunDiameterArcsec(t, obs), pos: bodyAltAz('Sun', t, obs) }
  }, [minute, obs])
  const day = Math.floor(minute / 86400000)
  const eclipse = useMemo(() => nextSolarEclipse(new Date(day * 86400000), obs), [day, obs])
  const deg = size / 3600
  return (
    <div className="space-y-5">
      <SunWarning />
      {!sun ? (
        <p className="text-[14px]">The Sun doesn’t rise here in the next two days.</p>
      ) : (
        <>
          <p className="text-[14px] text-pretty">
            {sun.best ? (
              <>
                Best time {formatDate(sun.noon, tz)}:{' '}
                <strong className="sp-num">
                  {formatTime(sun.best.from, tz)} to {formatTime(sun.best.to, tz)}
                </strong>
                . {sun.low ? 'The Sun stays low, so the air blurs it all day; around noon is the least bad.' : 'By then it stands above the thickest air, and the ground has not yet warmed enough to stir it.'}
              </>
            ) : (
              <>The Sun stays so low on {formatDate(sun.noon, tz)} that the air blurs any detail.</>
            )}
          </p>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Fact label="Now" value={pos.alt > 0 ? `${Math.round(pos.alt)}° high` : 'Not up'} note={pos.alt > 0 ? `in the ${compassText(pos.az)}` : undefined} />
            <Fact label="Rises and sets" value={sun.sunrise && sun.sunset ? `${formatTime(sun.sunrise, tz)}` : 'Up all day'} note={sun.sunrise && sun.sunset ? `to ${formatTime(sun.sunset, tz)}` : undefined} />
            <Fact label="Highest" value={`${Math.round(sun.noonAlt)}°`} note={`at ${formatTime(sun.noon, tz)}`} />
            <Fact label="Size in the sky" value={fmtAngle(deg)} note="nearly the same as the Moon" />
          </dl>
        </>
      )}
      {optics.kind === 'imaging' && <DiskMosaicPanel name="Sun" diameterDeg={deg} frame={{ w: optics.fovWidthDeg, h: optics.fovHeightDeg }} />}
      {optics.kind === 'visual' && (
        <p className="text-[13px] text-[var(--sp-text-2)]">
          At {Math.round(optics.magnification)}× your eyepiece shows {fmtAngle(optics.trueFovDeg)}: {optics.trueFovDeg > deg * 1.1 ? 'the whole Sun fits.' : 'only part of the Sun. A longer eyepiece shows all of it.'}
        </p>
      )}
      {eclipse && (
        <p className="text-[13px] text-pretty text-[var(--sp-text-2)]">
          Next solar eclipse seen from here: <strong>{new Intl.DateTimeFormat('en-US', { timeZone: tz, dateStyle: 'long' }).format(eclipse.peak)}</strong>, {eclipse.kind}, at its most at {formatTime(eclipse.peak, tz)} with {eclipse.covered > 0.995 ? 'all' : `${Math.round(eclipse.covered * 100)}%`} of the Sun covered.
        </p>
      )}
      <Suggestions list={help} className="sp-help" heading="What would help for the Sun" />
      <Note>
        A white-light filter shows sunspots. The red flames at the edge need a hydrogen-alpha solar telescope. The best hours are a rule of thumb: sites over water or grass stay steady longer.
      </Note>
    </div>
  )
}
