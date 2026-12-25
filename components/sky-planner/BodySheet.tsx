'use client'
// The card for what moves through the sky: a comet, an asteroid, a satellite or the Sun. The same card
// as ObjectSheet has for galaxies and planets: picture, can I see it now, what it is, and what to do next.
import { useEffect, useRef } from 'react'
import type { Observer } from 'astronomy-engine'
import { Camera, Check, Clock, Crosshair, ExternalLink, Frame, Gem, ListChecks, ListPlus, Satellite, Sun, X } from 'lucide-react'
import { aboutBody, bodyDifficulty, bodyRarity, yearsPerOrbit } from '@/lib/astronomy/about-body'
import { bodiesTonight, bodyId } from '@/lib/astronomy/bodies-tonight'
import { comaText, cometLook, tailHidden, tailText, type CometLook } from '@/lib/astronomy/comet-look'
import { bodyAltAz, eqjToHorMatrix, fixedAltAz, type NightWindow } from '@/lib/astronomy/ephemeris'
import { fmtAngle } from '@/lib/astronomy/framing'
import { horizonAltitude, type Horizon } from '@/lib/astronomy/horizon'
import type { OpticsReadout } from '@/lib/astronomy/optics'
import { heightText } from '@/lib/astronomy/satellites'
import { smallBodyAt, type SmallBody } from '@/lib/astronomy/small-bodies'
import { arcsec, asteroidLook, cometPhoto, takenOn, ZTF_CREDIT } from '@/lib/astronomy/small-body-photos'
import { compassText } from '@/lib/astronomy/star-hop'
import { sunDay, sunDiameterArcsec } from '@/lib/astronomy/sun-day'
import { formatDate, formatTime, nightWord } from '@/lib/astronomy/time'
import { GradeChip } from './ObjectSheet'
import { SatelliteSentences, useSatellite } from './SatelliteCard'
import { Facts, useWiki } from './SkyInfoSheet'
import { SunWarning } from './SunDay'
import { useSmallBodies } from './use-small-bodies'
import { reachOf } from './SmallBodies'
import { useNow } from './TelescopeSheet'

export interface BodySheetProps {
  /** "sun", "comet:…", "asteroid:…" or "sat:…" */
  id: string
  window: NightWindow
  viewingTime: Date
  obs: Observer
  horizon?: Horizon | null
  optics: OpticsReadout
  tz: string
  listed: boolean
  /** missing when the visitor hid the list */
  onList?: () => void
  onPlan: () => void
  /** turn the sky to it */
  onCenter: (alt: number, az: number) => void
  /** the fuller page about its kind; missing when the visitor hid that part */
  onMore?: () => void
  onClose: () => void
}

interface Picture {
  src: string
  alt: string
  credit: string
  href: string
  licence?: boolean
  note?: string
  fill?: boolean
}

const NASA = (id: string) => `https://images.nasa.gov/details/${id}`
const SAT_PHOTO: Record<string, Picture> = {
  'sat:25544': { src: '/sky/iss.webp', alt: 'The International Space Station above the Earth', credit: 'NASA, from Space Shuttle Discovery, 2011', href: NASA('s133e010447'), fill: true },
  'sat:20580': { src: '/sky/hubble.webp', alt: 'The Hubble Space Telescope in orbit', credit: 'NASA, from Space Shuttle Atlantis, 2009', href: NASA('s125e012033'), fill: true },
}

/** Close the card a button sits in. */
const shut = (e: React.MouseEvent<HTMLElement>) => e.currentTarget.closest('dialog')?.close()

function Shell({ onClose, picture, empty, chips, children }: { onClose: () => void; picture: Picture | null; empty: React.ReactNode; chips?: React.ReactNode; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="sp-body-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="sp-sheet m-auto w-[min(440px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel)] p-0 text-[var(--sp-text)] shadow-[0_30px_80px_-20px_rgb(0_0_0_/_0.9)]"
    >
      <div className="sticky top-0 z-10 flex h-0 justify-end">
        <button type="button" onClick={shut} aria-label="Close" className="sp-btn sp-btn-icon mt-3 mr-3 shrink-0 backdrop-blur-md">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-black">
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- small static file, no resizing needed
          <img src={picture.src} alt={picture.alt} className={picture.fill ? 'absolute inset-0 size-full object-cover' : `absolute inset-x-4 bottom-3 h-[calc(100%-70px)] w-[calc(100%-32px)] object-contain`} />
        ) : (
          <div className="absolute inset-0 grid place-content-center justify-items-center gap-2 px-8 pt-10 text-center text-[13px] text-[var(--sp-text-2)]">{empty}</div>
        )}
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/55 to-transparent" aria-hidden />
        {chips && <div className="absolute inset-x-3 top-3 flex flex-wrap gap-2 pr-10">{chips}</div>}
        {picture?.note && <p className="absolute bottom-2 left-2 max-w-[calc(100%-16px)] rounded-md bg-black/70 px-2 py-1 text-[11px] leading-snug">{picture.note}</p>}
      </div>
      <div className="p-4 sm:p-5">
        {children}
        {picture && (
          <p className="mt-3 text-[11.5px] text-[var(--sp-text-3)]">
            Picture:{' '}
            <a href={picture.href} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
              {picture.credit}
            </a>
            {picture.licence && (
              <>
                {' '}
                (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">CC BY 4.0</a>)
              </>
            )}
          </p>
        )}
      </div>
    </dialog>
  )
}

/** The expected glow and tail, in proportion to each other, north up and east left. */
function Sketch({ look }: { look: CometLook }) {
  const tail = tailHidden(look) ? 0 : look.tail
  const k = Math.min(45 / (look.coma / 2), 120 / (look.coma / 2 + tail))
  const head = Math.max(6, (k * look.coma) / 2)
  const long = k * tail
  const turn = -look.tailPa
  return (
    <svg viewBox="-80 -80 160 160" className="h-24 w-24 overflow-visible" role="img" aria-label="Drawing of the comet’s expected glow and tail">
      <defs>
        <radialGradient id="sp-comet-glow">
          <stop offset="0" stopColor="#e1fff6" stopOpacity="0.95" />
          <stop offset="0.3" stopColor="#aaf0e0" stopOpacity="0.45" />
          <stop offset="1" stopColor="#96e8d6" stopOpacity="0.06" />
        </radialGradient>
        <linearGradient id="sp-comet-tail" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#a0ebda" stopOpacity="0.45" />
          <stop offset="1" stopColor="#a0ebda" stopOpacity="0.03" />
        </linearGradient>
      </defs>
      <g transform={`rotate(${turn}) translate(0 ${long * 0.45})`}>
        {long > 0 && <path d={`M${-head * 0.75} 0L${-head * 0.75 - long * 0.1} ${-long}H${head * 0.75 + long * 0.1}L${head * 0.75} 0Z`} fill="url(#sp-comet-tail)" stroke="#aaf0e0" strokeOpacity="0.7" strokeDasharray="4 4" />}
        <circle r={head} fill="url(#sp-comet-glow)" stroke="#bef8ea" strokeOpacity="0.9" strokeDasharray="4 4" />
      </g>
    </svg>
  )
}

function Seen({ ok, headline, detail }: { ok: boolean; headline: string; detail?: string }) {
  const tone = ok ? 'var(--sp-good)' : 'var(--sp-warn)'
  return (
    <div className="flex items-start gap-2.5 rounded-xl border px-3 py-2.5" style={{ borderColor: `color-mix(in srgb, ${tone} 40%, transparent)`, background: `color-mix(in srgb, ${tone} 9%, transparent)` }}>
      <span className="mt-0.5" style={{ color: tone }}>
        {ok ? <Check className="size-4" aria-hidden /> : <Clock className="size-4" aria-hidden />}
      </span>
      <div className="min-w-0 text-[13px]">
        <p className="font-medium">{headline}</p>
        {detail && <p className="mt-0.5 text-[12px] text-pretty text-[var(--sp-text-2)]">{detail}</p>}
      </div>
    </div>
  )
}

function Title({ name, kind }: { name: string; kind: string }) {
  return (
    <>
      <h2 id="sp-body-title" className="mt-4 text-[19px] font-semibold tracking-[-0.01em]">
        {name}
      </h2>
      <p className="text-[12.5px] text-[var(--sp-text-3)]">{kind}</p>
    </>
  )
}

/** Wikipedia's summary where there is an article about this very object, our own words otherwise. */
function About({ id, own }: { id: string; own: string }) {
  const { load } = useWiki(id, true)
  if (load.state === 'loading')
    return (
      <div className="mt-3 min-h-[60px] space-y-2" aria-busy="true">
        <div className="sp-skeleton h-3 w-full rounded" />
        <div className="sp-skeleton h-3 w-11/12 rounded" />
        <div className="sp-skeleton h-3 w-4/5 rounded" />
      </div>
    )
  const info = load.state === 'ok' ? load.info : null
  return (
    <div className="mt-3 text-[13.5px] leading-relaxed text-pretty text-[var(--sp-text-2)]">
      <p className={info ? 'line-clamp-6' : ''}>{info ? info.extract : own}</p>
      {info && (
        <a href={info.url} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-[12px] text-[var(--sp-text-3)] underline-offset-2 hover:underline">
          From Wikipedia (CC BY-SA) <ExternalLink className="size-3" aria-hidden />
        </a>
      )}
    </div>
  )
}

function Actions({ children }: { children: React.ReactNode }) {
  return <div className="mt-4 flex flex-wrap justify-end gap-1.5 max-sm:*:grow">{children}</div>
}

function CometOrAsteroid({ b, ...p }: BodySheetProps & { b: SmallBody }) {
  const { window: w, viewingTime, obs, horizon, optics, tz } = p
  const best = bodiesTonight([b], w, obs, horizon)[0]
  const at = smallBodyAt(b, viewingTime, obs)
  const here = fixedAltAz(at.ra, at.dec, eqjToHorMatrix(viewingTime, obs))
  const comet = b.kind === 'comet'
  const look = (comet ? cometLook(b, best.bestTime, obs) : null)
  const rock = comet ? null : asteroidLook(b)
  const photo = comet ? cometPhoto(b) : null
  const hard = bodyDifficulty(b, best.mag)
  const rare = bodyRarity(b)
  const dark = bodyAltAz('Sun', viewingTime, obs).alt < -12
  const up = here.alt > (horizon ? horizonAltitude(horizon, here.az) : 0)
  const bright = best.mag <= reachOf(optics)
  const now = up && dark && bright
  const place = `${Math.round(here.alt)}° high in the ${compassText(here.az)}`
  const peak = best.maxAlt > 0 ? `At its best ${nightWord(w.darkStart, tz)} at ${formatTime(best.bestTime, tz)}, ${Math.round(best.maxAlt)}° high in the ${compassText(best.az)}.` : `It never ${horizon ? 'clears your horizon' : 'comes up'} while it is dark ${nightWord(w.darkStart, tz)}.`
  const headline = now ? `Up now, ${place}` : !bright ? `Too faint for your setup: magnitude ${best.mag.toFixed(1)}, and you reach about ${reachOf(optics).toFixed(0)}` : !up ? 'Not up at the chosen time' : 'Up, but the sky is not dark at the chosen time'
  const picture: Picture | null = photo
    ? { src: photo.sky, alt: `${b.name} on ${takenOn(photo.date)}, among the stars`, credit: ZTF_CREDIT.text, href: ZTF_CREDIT.href, fill: true, note: `Real photo from ${takenOn(photo.date)}. It changes from week to week.` }
    : rock?.src
      ? { src: rock.src, alt: rock.pic === 'photo' ? `${b.name}, seen by a large telescope` : `3D shape of ${b.name}`, credit: rock.credit!.text, href: rock.credit!.href, licence: true, note: rock.pic === 'photo' ? 'Real image from a large telescope' : 'Its measured shape, drawn by us, not a photo' }
      : null
  const orbit = yearsPerOrbit(b)
  const facts: [string, React.ReactNode][] = [
    ['Brightness', `about mag ${best.mag.toFixed(1)}`],
    ['From us', `${best.earth.toFixed(2)} AU`],
    ['From the Sun', `${best.sun.toFixed(2)} AU`],
    ['Moves', `${best.speed.toFixed(best.speed < 1 ? 2 : 1)}″ a minute`],
    ...(look ? ([['Glow, estimated', comaText(look)], ['Tail, estimated', tailHidden(look) ? 'behind the glow' : tailText(look)]] as [string, string][]) : []),
    ...(rock ? ([['Across', `${rock.km.toLocaleString('en-US')} km`], ['Size in the sky', `${arcsec(rock.km, best.earth).toFixed(2)}″, a dot`]] as [string, string][]) : []),
    ...(orbit && orbit < 200 ? ([['One orbit', `${orbit.toFixed(1)} years`]] as [string, string][]) : []),
  ]
  return (
    <Shell
      onClose={p.onClose}
      picture={picture}
      empty={
        <>
          {look && <Sketch look={look} />}
          <p className="font-medium text-[var(--sp-text)]">We have no image of this {comet ? 'comet' : 'asteroid'} yet</p>
          <p>{comet ? 'The glow and tail we expect, north up.' : 'It looks like a star in any telescope.'}</p>
        </>
      }
      chips={
        <>
          {p.optics.kind === 'imaging' && <GradeChip icon={<Camera className="size-3.5" aria-hidden />} title="To photograph" grade={hard} />}
          <GradeChip icon={<Gem className="size-3.5" aria-hidden />} title="Rarity" grade={rare} />
        </>
      }
    >
        <>
          <Seen ok={now} headline={headline} detail={peak} />
          <Title name={b.name} kind={comet ? 'Comet' : b.name === '1 Ceres' ? 'Dwarf planet in the asteroid belt' : 'Asteroid'} />
          <About id={p.id} own={aboutBody(b, viewingTime, rock)} />
          <Facts rows={facts} />
          {p.optics.kind === 'imaging' && <p className="mt-2 text-[11.5px] text-[var(--sp-text-3)]">{hard.note}</p>}
          <Actions>
            {p.onList && (
              <button type="button" className="sp-btn sp-btn-sm" onClick={(e) => { if (p.listed) shut(e); p.onList!() }}>
                {p.listed ? <ListChecks className="size-3.5" aria-hidden /> : <ListPlus className="size-3.5" aria-hidden />}
                {p.listed ? 'In my list' : 'Add to my list'}
              </button>
            )}
            <button type="button" className="sp-btn sp-btn-sm sp-btn-primary" onClick={(e) => { shut(e); p.onPlan() }}>
              <Frame className="size-3.5" aria-hidden /> Plan framing
            </button>
            <button type="button" className="sp-btn sp-btn-sm" disabled={here.alt < -5} onClick={(e) => { p.onCenter(here.alt, here.az); shut(e) }}>
              <Crosshair className="size-3.5" aria-hidden /> Center in sky
            </button>
          </Actions>
          {p.onMore && <More onClick={(e) => { shut(e); p.onMore!() }}>All comets and asteroids tonight</More>}
        </>
    </Shell>
  )
}

function More({ onClick, children }: { onClick: (e: React.MouseEvent<HTMLElement>) => void; children: React.ReactNode }) {
  return (
    <p className="mt-3 text-right">
      <button type="button" onClick={onClick} className="min-h-6 text-[12.5px] text-[var(--sp-accent-hi)] underline-offset-2 hover:underline">
        {children}
      </button>
    </p>
  )
}

function SatelliteView(p: BodySheetProps) {
  const now = useNow(30000)
  const { s, live, failed } = useSatellite(p.id, p.viewingTime, now, p.obs, p.horizon)
  return (
    <Shell
      onClose={p.onClose}
      picture={SAT_PHOTO[p.id] ?? null}
      empty={
        <>
          <Satellite className="size-9 text-[var(--sp-accent-hi)]" strokeWidth={1.3} aria-hidden />
          <p>We have no image of this one. In the sky it is a steady moving light, like a star that walks.</p>
        </>
      }
    >
      {failed ? (
          <>
            <Title name="Satellite" kind="Details can’t be loaded right now" />
          </>
        ) : !s ? (
          <div className="sp-skeleton h-40 w-full" aria-busy="true" aria-label="Loading this satellite" />
        ) : (
          <>
            <Seen ok={s.state === 'visible'} headline={s.state === 'visible' ? 'In the sky at the chosen time' : s.state === 'shadow' ? 'In the Earth’s shadow at the chosen time' : 'Not up at the chosen time'} />
            <Title name={s.name} kind="Satellite" />
            <About id={p.id} own={`${s.story} It shines only by reflected sunlight, so it fades when it runs into the Earth’s shadow.`} />
            <Facts rows={[['Height', heightText(s)], ['One orbit', `${Math.round(s.period)} minutes`]]} />
            <SatelliteSentences s={s} live={live} time={p.viewingTime} now={now} horizon={p.horizon} tz={p.tz} />
            <Actions>
              <button type="button" className="sp-btn sp-btn-sm" disabled={s.alt < -5} onClick={(e) => { p.onCenter(s.alt, s.az); shut(e) }}>
                <Crosshair className="size-3.5" aria-hidden /> Center in sky
              </button>
            </Actions>
            {p.onMore && <More onClick={(e) => { shut(e); p.onMore!() }}>Satellite trails in your photos tonight</More>}
          </>
        )}
    </Shell>
  )
}

function SunView(p: BodySheetProps) {
  const { viewingTime: t, obs, tz } = p
  const pos = bodyAltAz('Sun', t, obs)
  const day = sunDay(t, obs)
  return (
    <Shell onClose={p.onClose} picture={{ src: '/sky/sun.webp', alt: 'The Sun in ultraviolet light', credit: 'NASA, Solar Dynamics Observatory', href: NASA('PIA21582'), note: 'Seen in ultraviolet light, from space' }} empty={<Sun className="size-9" aria-hidden />}>
        <>
          <SunWarning />
          <Title name="The Sun" kind="Our star" />
          <About id="sun" own="The Sun is an ordinary star, 109 times as wide as the Earth, and close enough to see its surface change from day to day. With a certified solar filter over the front of a telescope you can follow dark sunspots as they cross it in about two weeks." />
          <Facts
            rows={[
              ['At the chosen time', pos.alt > 0 ? `${Math.round(pos.alt)}° high in the ${compassText(pos.az)}` : 'below the horizon'],
              ['Size in the sky', fmtAngle(sunDiameterArcsec(t, obs) / 3600)],
              ...(day ? ([['Highest', `${Math.round(day.noonAlt)}° at ${formatTime(day.noon, tz)}, ${formatDate(day.noon, tz)}`]] as [string, string][]) : []),
            ]}
          />
          <Actions>
            <button type="button" className="sp-btn sp-btn-sm" disabled={pos.alt < -5} onClick={(e) => { p.onCenter(pos.alt, pos.az); shut(e) }}>
              <Crosshair className="size-3.5" aria-hidden /> Center in sky
            </button>
            {p.onMore && (
              <button type="button" className="sp-btn sp-btn-sm sp-btn-primary" onClick={(e) => { shut(e); p.onMore!() }}>
                Plan a day with the Sun
              </button>
            )}
          </Actions>
        </>
    </Shell>
  )
}

export function BodySheet(p: BodySheetProps) {
  const small = /^(comet|asteroid):/.test(p.id)
  const data = useSmallBodies(small)
  if (p.id === 'sun') return <SunView {...p} />
  if (!small) return <SatelliteView {...p} />
  const b = data?.bodies.find((x) => bodyId(x) === p.id)
  if (b) return <CometOrAsteroid {...p} b={b} />
  return (
    <Shell onClose={p.onClose} picture={null} empty={null}>
        <>
          <Title name={p.id.slice(p.id.indexOf(':') + 1)} kind={p.id.startsWith('comet') ? 'Comet' : 'Asteroid'} />
          {data === undefined ? <div className="sp-skeleton mt-3 h-32 w-full" aria-busy="true" aria-label="Loading" /> : <p className="mt-3 text-[13.5px] text-[var(--sp-text-2)]">{data ? 'It is no longer on the list: comets drop off once they are far from the Sun.' : 'The list of comets and asteroids can’t be loaded right now. Close this and try again in a minute.'}</p>}
        </>
    </Shell>
  )
}
