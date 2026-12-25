'use client'
import { useMemo } from 'react'
import { Crosshair } from 'lucide-react'
import type { Observer } from 'astronomy-engine'
import type { Horizon } from '@/lib/astronomy/horizon'
import { focusStars } from '@/lib/astronomy/focus-star'
import type { Hardware } from '@/lib/astronomy/types'
import { useCatalogue } from '@/components/store/client'
import { Suggestions } from '@/components/suite/Suggestions'
import { suggestFocus } from '@/lib/suggest/sun'
import { compassText } from '@/lib/astronomy/star-hop'
import { inText } from '@/lib/astronomy/time'
import type { SkyPlace } from './TelescopeSheet'
import { Note } from './FeatureSheet'

export function FocusStars({ place, time, obs, horizon, hardware, onShow }: { place: SkyPlace | null; time: Date; obs: Observer; horizon?: Horizon | null; hardware: Hardware; onShow: (ra: number, dec: number) => void }) {
  const imaging = hardware.mode === 'imaging'
  const items = useCatalogue(true)
  const help = useMemo(() => suggestFocus(hardware, items ?? []), [hardware, items])
  const stars = useMemo(() => (place ? focusStars(place.ra, place.dec, time, obs, 4, horizon) : []), [place, time, obs, horizon])
  if (!place) return <p className="text-[13px] text-[var(--sp-text-2)]">Pick a target in the sky or the list first, then come back for a star near it.</p>
  return (
    <div className="space-y-4">
      <p className="text-[14px] text-pretty">
        {stars.length ? <>Focus on one of these before you go to {inText(place.name)}. They are bright, high enough for steady air and single stars, best first.</> : <>No bright star is well placed near {inText(place.name)} at this time. Any bright star above about 35° will do.</>}
      </p>
      {stars.length > 0 && (
        <ol className="divide-y divide-[var(--sp-border)] rounded-xl border border-[var(--sp-border)]">
          {stars.map((s) => (
            <li key={s.hip} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-[14px] font-medium">
                  {s.name} <span className="sp-num font-normal text-[var(--sp-text-3)]">mag {s.mag.toFixed(1)}</span>
                </p>
                <p className="sp-num text-[12.5px] text-pretty text-[var(--sp-text-2)]">
                  {Math.round(s.sep)}° from {inText(place.name)} · {Math.round(s.alt)}° high in the {compassText(s.az)}
                </p>
                {!s.sameSide && <p className="text-[12px] text-[var(--sp-text-3)]">On the other side of the meridian: an equatorial mount may flip on the way.</p>}
              </div>
              <button type="button" className="sp-btn sp-btn-sm shrink-0" onClick={() => onShow(s.ra, s.dec)} aria-label={`Show ${s.name} in the sky`}>
                <Crosshair className="size-3.5" aria-hidden />
                Show
              </button>
            </li>
          ))}
        </ol>
      )}
      <Suggestions list={help} className="sp-help" heading="What would help you focus" />
      <Note>
        {imaging
          ? 'With a Bahtinov mask, focus until the middle spike sits exactly between the other two. Without one, take short exposures and make the star as small as you can. Focus again when the temperature drops a few degrees.'
          : 'Turn the focuser slowly through the sharpest point and back again. A star in focus is the smallest it gets.'}
      </Note>
    </div>
  )
}
