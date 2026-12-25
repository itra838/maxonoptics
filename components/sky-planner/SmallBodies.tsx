'use client'
// Comets and bright asteroids for tonight, with estimated brightness, height, movement and framing.
import { useMemo, useState } from 'react'
import { Crosshair, Frame, ListChecks, ListPlus } from 'lucide-react'
import type { Observer } from 'astronomy-engine'
import type { Horizon } from '@/lib/astronomy/horizon'
import type { NightWindow } from '@/lib/astronomy/ephemeris'
import { formatCoords } from '@/lib/astronomy/coords'
import type { OpticsReadout } from '@/lib/astronomy/optics'
import { brightNight } from '@/lib/astronomy/night-companion'
import { comaText, cometLook, tailHidden, tailText } from '@/lib/astronomy/comet-look'
import { aboutBody } from '@/lib/astronomy/about-body'
import { bodiesTonight, bodyId, type TonightBody } from '@/lib/astronomy/bodies-tonight'
import type { SmallBodiesPayload } from '@/lib/astronomy/small-bodies'
import { compassText } from '@/lib/astronomy/star-hop'
import { formatDate, formatTime } from '@/lib/astronomy/time'
import { asteroidLook, cometPhoto } from '@/lib/astronomy/small-body-photos'
import { SmallBodyPicture } from './SmallBodyPicture'
import { MiniSkyChart } from './MiniSkyChart'
import { BrightNight, Choice, Note } from './FeatureSheet'

/** Faintest worth listing for this gear. */
export const reachOf = (o: OpticsReadout) => (o.kind === 'imaging' ? 15 : o.limitingMag)

function Look({ b, obs }: { b: TonightBody; obs: Observer }) {
  if (b.body.kind !== 'comet') {
    const rock = asteroidLook(b.body)
    return rock && <SmallBodyPicture name={b.body.name} earth={b.earth} asteroid={rock} />
  }
  const look = cometLook(b.body, b.bestTime, obs)
  const photo = cometPhoto(b.body)
  return (
    <>
    {photo ? <SmallBodyPicture name={b.body.name} earth={b.earth} comet={photo} /> : <p>We have no image of this comet yet.</p>}
    <p>
      In photos, expect a glow {comaText(look)}{tailHidden(look) ? '; its tail points nearly away from us, behind the glow' : ` and a tail ${tailText(look)}`}. These are estimates; Plan framing draws them to scale.
    </p>
    </>
  )
}

export function SmallBodies({ initial, data, window: w, obs, horizon, optics, tz, isListed, onList, onFrame, onShow }: { initial?: string | null; data: SmallBodiesPayload | null | undefined; window: NightWindow; obs: Observer; horizon?: Horizon | null; optics: OpticsReadout; tz: string; isListed: (id: string) => boolean; /** missing when the visitor hid the list */ onList?: (id: string) => void; /** open it in the planner, by id */ onFrame: (id: string) => void; onShow: (ra: number, dec: number) => void }) {
  const [kind, setKind] = useState<'comet' | 'asteroid'>(initial?.startsWith('asteroid:') ? 'asteroid' : 'comet')
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<string | null>(initial ? initial.slice(initial.indexOf(':') + 1) : null)
  const list = useMemo(() => (data ? bodiesTonight(data.bodies, w, obs, horizon) : []), [data, w, obs, horizon])
  if (data === undefined) return <div className="sp-skeleton h-40 w-full" aria-busy="true" aria-label="Loading comets and asteroids" />
  if (data === null) return <p className="text-[13.5px] text-[var(--sp-text-2)]">The list of comets and asteroids can’t be loaded right now. Close this and try again in a minute.</p>
  const reach = reachOf(optics)
  const mine = list.filter((b) => b.body.kind === kind).sort((a, b) => a.mag - b.mag)
  const good = mine.filter((b) => b.maxAlt >= 15 && b.mag <= reach)
  // One opened from the sky or search is listed even when it is out of reach tonight.
  const shown = all ? mine : mine.filter((b) => good.includes(b) || b.body.name === open)
  return (
    <div className="space-y-4">
      <BrightNight kind={brightNight(w, obs)} night={formatDate(w.darkStart, tz)} />
      <div className="flex flex-wrap items-center gap-2">
        <Choice label="Kind" value={kind} onChange={(k) => { setKind(k); setOpen(null) }} options={[['comet', 'Comets'], ['asteroid', 'Bright asteroids']]} />
        <button type="button" className="sp-btn sp-btn-sm" aria-pressed={all} onClick={() => setAll((a) => !a)}>
          {all ? 'Only those in reach' : `Show all ${mine.length}`}
        </button>
      </div>
      <p className="text-[13.5px] text-pretty text-[var(--sp-text-2)]">
        {good.length
          ? `${good.length} ${kind === 'comet' ? (good.length === 1 ? 'comet gets' : 'comets get') : good.length === 1 ? 'asteroid gets' : 'asteroids get'} high enough at night on ${formatDate(w.darkStart, tz)} and ${good.length === 1 ? 'is' : 'are'} within reach of your setup (about magnitude ${reach.toFixed(0)}).`
          : `No ${kind} is both high enough in the dark and within reach of your setup (about magnitude ${reach.toFixed(0)}) on ${formatDate(w.darkStart, tz)}.`}
      </p>
      {shown.length > 0 && (
        <ul className="divide-y divide-[var(--sp-border)] rounded-xl border border-[var(--sp-border)]">
          {shown.map((b) => {
            const isOpen = open === b.body.name
            // One pixel of drift for a camera; nothing to state for the eye.
            const limit = optics.kind === 'imaging' && b.speed > 0 ? (optics.scaleArcsecPerPx * 2 * 60) / b.speed : null
            return (
              <li key={b.body.name}>
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : b.body.name)} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-[var(--sp-panel-2)]">
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium">{b.body.name}</span>
                    <span className="sp-num block text-[12.5px] text-[var(--sp-text-2)]">{b.maxAlt < 0 ? horizon ? 'Never clears your horizon in the dark' : 'Not up in the dark' : `Highest ${Math.round(b.maxAlt)}° in the ${compassText(b.az)} at ${formatTime(b.bestTime, tz)}`}</span>
                  </span>
                  <span className="sp-num shrink-0 text-right text-[13px]">
                    mag {b.mag.toFixed(1)}
                    <span className="block text-[11.5px] text-[var(--sp-text-3)]">{b.body.kind === 'comet' ? 'estimate' : ''}</span>
                  </span>
                </button>
                {isOpen && (
                  <div className="grid gap-3 px-3 pb-3 sm:grid-cols-2">
                    <div className="h-[180px] overflow-hidden rounded-lg border border-[var(--sp-border)]">
                      <MiniSkyChart ra={b.ra} dec={b.dec} fieldDeg={20} lines={[]} ring={[b.ra, b.dec]} label={`Star chart around ${b.body.name}, 20 degrees wide`} />
                    </div>
                    <div className="space-y-2 text-[13px] text-[var(--sp-text-2)]">
                      <p>{aboutBody(b.body, b.bestTime, b.body.kind === 'asteroid' ? asteroidLook(b.body) : null)}</p>
                      <p className="sp-num">{formatCoords(b)} (J2000) at {formatTime(b.bestTime, tz)}</p>
                      <p>
                        {b.earth.toFixed(2)} AU from us and {b.sun.toFixed(2)} AU from the Sun, {Math.round(b.elongation)}° away from it in the sky.
                      </p>
                      <Look b={b} obs={obs} />
                      <p>
                        It moves {b.speed < 1 ? b.speed.toFixed(2) : b.speed.toFixed(1)}″ a minute against the stars{limit != null ? `: with your camera, keep each exposure under about ${limit >= 120 ? `${Math.round(limit / 60)} minutes` : `${Math.max(1, Math.round(limit))} seconds`} so it doesn’t blur` : ''}.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" className="sp-btn sp-btn-sm sp-btn-primary" onClick={() => onFrame(bodyId(b.body))}>
                          <Frame className="size-3.5" aria-hidden />
                          Plan framing
                        </button>
                        {onList && (
                          <button type="button" className="sp-btn sp-btn-sm" onClick={() => onList(bodyId(b.body))}>
                            {isListed(bodyId(b.body)) ? <ListChecks className="size-3.5" aria-hidden /> : <ListPlus className="size-3.5" aria-hidden />}
                            {isListed(bodyId(b.body)) ? 'In my list' : 'Add to my list'}
                          </button>
                        )}
                        <button type="button" className="sp-btn sp-btn-sm" onClick={() => onShow(b.ra, b.dec)}>
                          <Crosshair className="size-3.5" aria-hidden />
                          Center in sky
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <Note>
        {kind === 'comet' ? 'Comets are unpredictable: real ones are often a magnitude or two brighter or fainter than this estimate, and a spread-out glow looks fainter than its number. ' : ''}
        Positions are for the best time of that night, worked out from NASA/JPL’s Small-Body Database
        {data.source === 'saved' ? `. JPL can’t be reached right now, so these orbits are from ${formatDate(new Date(data.fetchedAt), tz)}; positions may be a little off.` : ', refreshed once a day.'}
      </Note>
    </div>
  )
}
