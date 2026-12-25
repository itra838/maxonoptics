'use client'
// Pointing a telescope without a motor: live direction and height, and a hop from star to star.
import { useEffect, useMemo, useState } from 'react'
import { Compass } from 'lucide-react'
import type { Observer } from 'astronomy-engine'
import { eqjToHorMatrix, fixedAltAz } from '@/lib/astronomy/ephemeris'
import { compassText, fistsText, FINDER_FIELD, seenAngle, starHop, wayText, type FinderView, type HopPoint } from '@/lib/astronomy/star-hop'
import type { SkyPlace } from './TelescopeSheet'
import { inText } from '@/lib/astronomy/time'
import { cap, Choice, Fact, Note } from './FeatureSheet'

const SIZE = 340

function HopChart({ hop, name, view }: { hop: NonNullable<ReturnType<typeof starHop>>; name: string; view: FinderView }) {
  const path: HopPoint[] = [...hop.hops.map((h) => h.from), hop.hops[hop.hops.length - 1].to]
  const sx = view === 'eye' ? 1 : -1
  const sy = view === 'inverted' ? 1 : -1
  const xs = path.map((p) => p.x * sx)
  const ys = path.map((p) => p.y * sy)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2
  const span = Math.max(FINDER_FIELD * 1.6, Math.max(...xs) - Math.min(...xs) + 4, Math.max(...ys) - Math.min(...ys) + 4)
  const k = SIZE / span
  const at = (p: HopPoint): [number, number] => [(p.x * sx - cx) * k, (p.y * sy - cy) * k]
  const size = (m: number | null) => Math.max(0.9, 5 - (m ?? 4) * 0.72)
  return (
    <svg viewBox={`${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`} className="mx-auto block w-full max-w-[360px] rounded-xl border border-[var(--sp-border)] bg-[#060913]" role="img" aria-label={`Star chart with ${hop.hops.length} ${hop.hops.length === 1 ? 'step' : 'steps'} from ${hop.start.name} to ${name}`}>
      {hop.field.map((p, i) => {
        const [x, y] = at(p)
        return Math.abs(x) < SIZE / 2 && Math.abs(y) < SIZE / 2 ? <circle key={i} cx={x} cy={y} r={size(p.mag)} fill="#c9d6f5" opacity="0.75" /> : null
      })}
      <circle cx={at(path[path.length - 1])[0]} cy={at(path[path.length - 1])[1]} r={(FINDER_FIELD / 2) * k} fill="none" stroke="#33466f" strokeDasharray="4 4" />
      <polyline points={path.map((p) => at(p).join()).join(' ')} fill="none" stroke="var(--sp-accent-hi)" strokeWidth="1.5" strokeDasharray="5 4" />
      {path.map((p, i) => {
        const [x, y] = at(p)
        const end = i === path.length - 1
        return (
          <g key={i}>
            {end ? <path d={`M${x - 9} ${y}h5m8 0h5M${x} ${y - 9}v5m0 8v5`} stroke="#fff" strokeWidth="1.6" /> : <circle cx={x} cy={y} r={size(p.mag) + 0.6} fill="#fff8e6" />}
            <circle cx={x} cy={y} r="11" fill="none" stroke="var(--sp-accent-hi)" opacity={end ? 1 : 0.6} />
            <text x={x + (x > 60 ? -15 : 15)} y={y + 4} textAnchor={x > 60 ? 'end' : 'start'} fontSize="11.5" fontWeight="600" fill="#fff" stroke="#060913" strokeWidth="3" paintOrder="stroke">
              {end ? name : i === 0 ? p.name : String(i)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/** Compass heading, only after the visitor asks for it. iPhones need permission each visit. */
function useCompass() {
  const [on, setOn] = useState(false)
  const [heading, setHeading] = useState<number | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  useEffect(() => {
    if (!on) return
    let got = false
    const read = (e: DeviceOrientationEvent) => {
      const ios = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading
      const h = typeof ios === 'number' ? ios : e.absolute && e.alpha != null ? 360 - e.alpha : null
      if (h == null) return
      got = true
      setHeading(Math.round(h) % 360)
    }
    window.addEventListener('deviceorientationabsolute', read as EventListener)
    window.addEventListener('deviceorientation', read)
    const t = window.setTimeout(() => {
      if (got) return
      setMessage('This device gave no compass reading.')
      setOn(false)
    }, 2500)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('deviceorientationabsolute', read as EventListener)
      window.removeEventListener('deviceorientation', read)
    }
  }, [on])
  const start = async () => {
    setMessage(null)
    try {
      const E = window.DeviceOrientationEvent as (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }) | undefined
      if (!E) return setMessage('This device has no compass the browser can use.')
      if (E.requestPermission && (await E.requestPermission()) !== 'granted') return setMessage('The compass stays off: permission was not given.')
      setOn(true)
    } catch {
      setMessage('The browser didn’t allow the compass.')
    }
  }
  return { on, heading, message, start }
}

export function FindByHand({ place, time, live, obs }: { place: SkyPlace | null; time: Date; live: boolean; obs: Observer }) {
  const [view, setView] = useState<FinderView>('eye')
  const compass = useCompass()
  // The route only needs to be redone every few minutes; the height and direction follow the clock.
  const slow = Math.floor(time.getTime() / 300000) * 300000
  const { name, ra, dec } = place ?? {}
  const hop = useMemo(() => (name != null && ra != null && dec != null ? starHop({ name, ra, dec }, new Date(slow), obs) : null), [name, ra, dec, slow, obs])
  if (!place) return <p className="text-[13px] text-[var(--sp-text-2)]">Pick a target in the sky or the list first, then come back for the way to it.</p>
  const p = fixedAltAz(place.ra, place.dec, eqjToHorMatrix(time, obs))
  const later = fixedAltAz(place.ra, place.dec, eqjToHorMatrix(new Date(time.getTime() + 600000), obs))
  const drift = later.alt - p.alt
  const off = compass.heading != null ? ((p.az - compass.heading + 540) % 360) - 180 : null
  return (
    <div className="space-y-5">
      {p.alt < 0 ? (
        <p className="text-[14px]">{cap(inText(place.name))} is below the horizon {live ? 'right now' : 'at that time'}. {drift > 0 ? 'It is on its way up.' : ''}</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Fact label={live ? 'Height now' : 'Height'} value={`${p.alt.toFixed(1)}°`} note={`${fistsText(p.alt)} at arm’s length above a flat horizon, ${Math.abs(drift) < 0.3 ? 'level now' : drift > 0 ? 'rising' : 'sinking'}`} />
            <Fact label="Direction" value={`${p.az.toFixed(1)}°`} note={`${compassText(p.az)}, counted from true north through east`} />
            <Fact
              label="Phone compass"
              value={compass.heading != null ? `${compass.heading}°` : <button type="button" className="sp-btn sp-btn-sm" onClick={() => void compass.start()} disabled={compass.on}><Compass className="size-3.5" aria-hidden />Use it</button>}
              note={compass.message ?? (off != null ? (Math.abs(off) < 5 ? 'facing the right way' : `turn ${Math.abs(Math.round(off))}° ${off > 0 ? 'right' : 'left'}`) : 'optional, and only a rough guide')}
            />
          </dl>
          {compass.heading != null && <Note>Hold the phone flat and away from the mount: metal and motors pull it off. It can be several degrees wrong, and it may point to magnetic north, which differs from true north by up to about 15° in the US.</Note>}
        </>
      )}
      {p.alt >= 0 &&
        (hop ? (
          <section aria-labelledby="sp-hop-h">
            <h3 id="sp-hop-h" className="text-[15px] font-semibold">
              Hop there from {hop.start.name}
            </h3>
            <p className="mt-0.5 mb-3 text-[13px] text-pretty text-[var(--sp-text-2)]">
              Start at {hop.start.name}, a bright star (magnitude {hop.start.mag!.toFixed(1)}) {Math.round(hop.start.alt)}° high in the {compassText(hop.start.az)}. Every star on the way shows in a small finder.
            </p>
            <Choice label="How your finder shows the sky" value={view} onChange={setView} options={[['eye', 'By eye or red dot'], ['inverted', 'Upside-down finder'], ['mirror', 'Mirrored finder']]} />
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <HopChart hop={hop} name={place.name} view={view} />
              <ol className="space-y-2 text-[13.5px]">
                {hop.hops.map((h, i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className="sp-num grid size-6 shrink-0 place-items-center rounded-full border border-[var(--sp-border-strong)] text-[12px]">{i + 1}</span>
                    <span>
                      Go <strong className="sp-num">{h.deg < 1 ? `${Math.round(h.deg * 60)}′` : `${h.deg.toFixed(1)}°`}</strong> {wayText(seenAngle(h.angle, view))} to {h.to.hip == null ? <strong>{inText(place.name)}</strong> : <>{h.to.name} <span className="text-[var(--sp-text-3)]">(magnitude {h.to.mag!.toFixed(1)})</span></>}.
                    </span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="mt-3">
              <Note>Up means towards the top of the sky, at the time shown. The dashed circle is a {FINDER_FIELD}° finder view around {inText(place.name)}. Straight finders usually show the sky upside down; right-angle ones mirror it left to right, unless they say “correct image”.</Note>
            </div>
          </section>
        ) : (
          <p className="text-[13px] text-[var(--sp-text-2)]">{p.alt < 20 && drift > 0 ? `${cap(inText(place.name))} is still low, in thick air. Wait until it is higher: a star hop from a bright star usually opens up then.` : 'There is no good star hop from a bright star at this time, so use the height and direction above.'}</p>
        ))}
    </div>
  )
}
