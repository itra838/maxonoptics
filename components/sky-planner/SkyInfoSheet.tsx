'use client'
// Card for a star, a constellation or a star pattern tapped in the sky (or found in search):
// a chart of where it is, whether and when you can see it from here, catalogue facts, how to
// photograph it with your own gear, links to what is in and around it, and a Wikipedia summary.
// Facts come from the d3-celestial catalogue (see lib/astronomy/sky-index.ts); values the catalogue
// does not have are left out rather than guessed.
import { decText, raText } from '@/lib/photo-check/position'
import { useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import type { Observer } from 'astronomy-engine'
import { Check, Clock, Crosshair, ExternalLink, Frame, RotateCw, X } from 'lucide-react'
import type { ObjectInfo } from '@/app/api/object-info/route'
import { displayId, TYPE_LABEL } from '@/lib/astronomy/catalog'
import { eqjToHorMatrix, eqjVector, horToAltAz, rotate, type NightWindow } from '@/lib/astronomy/ephemeris'
import { bestEveningMonth } from '@/lib/astronomy/insights'
import type { OpticsReadout } from '@/lib/astronomy/optics'
import {
  ASTERISMS,
  ASTERISM_WIKI,
  CONSTELLATION_FACTS,
  asterismsIn,
  brightestIn,
  colourName,
  deepSkyIn,
  deepSkyNear,
  figureSpan,
  lensFor,
  mosaicFor,
  nakedEyeCount,
  npfSeconds,
  starFacts,
  starWikiTitles,
  temperatureFromBV,
  type Poly,
  type Span,
  type StarFacts,
} from '@/lib/astronomy/sky-index'
import { STARS } from '@/lib/astronomy/star-catalog'
import { formatTime } from '@/lib/astronomy/time'
import type { Hardware } from '@/lib/astronomy/types'
import type { Horizon } from '@/lib/astronomy/horizon'
import { clearFnFor, nightCurve } from '@/lib/astronomy/visibility'
import { MiniSkyChart } from './MiniSkyChart'

export interface SkyInfoContext {
  obs: Observer
  window: NightWindow
  tz: string
  latitude: number
  viewingTime: Date
  hardware: Hardware
  optics: OpticsReadout
  horizon?: Horizon | null
}

type Load = { state: 'idle' } | { state: 'loading' } | { state: 'ok'; info: ObjectInfo } | { state: 'error'; message: string }

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
const compass = (az: number) => COMPASS[Math.round((((az % 360) + 360) % 360) / 45) % 8]
const COMMON_LENSES = [14, 20, 24, 28, 35, 50, 85, 105, 135, 200]
const fmt = (n: number, d = 0) => n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d })
const ordinal = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return `${n}${s}`
}

/** Sensor size and pixel pitch to plan with: the user's camera, else a stated typical full-frame body. */
function cameraFor(h: Hardware) {
  if (h.mode === 'imaging' && h.pixelUm > 0 && h.sensorWidthPx > 0)
    return { w: (h.sensorWidthPx * h.pixelUm) / 1000, h: (h.sensorHeightPx * h.pixelUm) / 1000, pixel: h.pixelUm, own: true }
  return { w: 36, h: 24, pixel: 5.9, own: false }
}

interface Visibility {
  up: boolean
  headline: string
  detail: string
}

function visibilityOf(ra: number, dec: number, ctx: SkyInfoContext, noun: string): Visibility {
  const m = eqjToHorMatrix(ctx.viewingTime, ctx.obs)
  const { alt, az } = horToAltAz(rotate(m, eqjVector(ra, dec)))
  const lat = ctx.latitude
  const maxAlt = 90 - Math.abs(lat - dec)
  const circumpolar = lat >= 0 ? dec >= 90 - lat : dec <= -90 - lat
  const month = bestEveningMonth(ra)
  if (maxAlt <= 0) return { up: false, headline: `Never rises from your latitude`, detail: `${noun} stays below the horizon all year at ${fmt(Math.abs(lat), 1)}°${lat >= 0 ? 'N' : 'S'}; it needs a trip ${dec < 0 ? 'south' : 'north'}.` }
  const curve = nightCurve((d) => horToAltAz(rotate(eqjToHorMatrix(d, ctx.obs), eqjVector(ra, dec))).alt, ctx.window, ctx.obs, 30, 5, clearFnFor({ id: '', ra, dec }, ctx.obs, ctx.horizon))
  // Only the dark hours count: an object can be highest in daylight, which is no use to anyone.
  const dark = curve.points.filter((p) => p.sunAlt <= -12 && !p.hidden)
  const peak = dark.reduce((a, p) => (p.alt > a.alt ? p : a), dark[0] ?? curve.peak)
  const first = dark[0]
  const last = dark.at(-1)
  let peakText = 'Not up during the dark hours'
  if (peak.alt > 0) {
    if (peak === first && last && last.alt < peak.alt - 2) peakText = `Highest as darkness falls (${Math.round(peak.alt)}° at ${formatTime(peak.t, ctx.tz)}), then sinking`
    else if (peak === last && first && first.alt < peak.alt - 2) peakText = `Climbing all night, ${Math.round(peak.alt)}° by ${formatTime(peak.t, ctx.tz)}`
    else peakText = `Highest at ${formatTime(peak.t, ctx.tz)}, ${Math.round(peak.alt)}° up`
  }
  const extra = circumpolar ? 'Never sets from here.' : `Best evenings around ${month}.`
  if (alt > 0)
    return { up: true, headline: `Up now, ${Math.round(alt)}° high in the ${compass(az)}`, detail: `${peakText}. ${extra}` }
  return { up: false, headline: 'Below the horizon at the chosen time', detail: `${peakText}. ${extra} Peaks at ${Math.round(maxAlt)}° from your latitude.` }
}

export function useWiki(id: string, enabled: boolean) {
  const [load, setLoad] = useState<Load>(enabled ? { state: 'loading' } : { state: 'idle' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled) return
    // Stale responses are ignored rather than aborted (aborting shows a harmless AbortError in dev).
    let stale = false
    fetch(`/api/object-info?id=${encodeURIComponent(id)}`)
      .then(async (r) => {
        const j = (await r.json()) as ObjectInfo & { error?: string }
        if (r.status === 404) {
          if (!stale) setLoad({ state: 'idle' })
          return
        }
        if (!r.ok || j.error) throw new Error(j.error ?? `HTTP ${r.status}`)
        if (!stale) setLoad({ state: 'ok', info: j })
      })
      .catch((e: unknown) => {
        if (!stale) setLoad({ state: 'error', message: e instanceof Error ? e.message : 'Could not load' })
      })
    return () => {
      stale = true
    }
  }, [id, enabled, attempt])
  const retry = () => {
    setLoad({ state: 'loading' })
    setAttempt((a) => a + 1)
  }
  return { load, retry }
}

export function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-panel-2)] px-3 py-2.5">
      {rows.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[10px] tracking-[0.08em] text-[var(--sp-text-3)] uppercase">{k}</dt>
          <dd className="sp-num mt-0.5 text-[12.5px] text-[var(--sp-text)]">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-4">
      <h3 className="text-[10.5px] font-medium tracking-[0.1em] text-[var(--sp-text-3)] uppercase">{title}</h3>
      <div className="mt-1.5">{children}</div>
    </section>
  )
}

function Chips({ items, onOpen }: { items: { id: string; label: string; meta?: string }[]; onOpen: (id: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((it) => (
        <button key={it.id} type="button" className="sp-chip-link" onClick={() => onOpen(it.id)}>
          {it.label}
          {it.meta && <span className="sp-num text-[var(--sp-text-3)]">{it.meta}</span>}
        </button>
      ))}
    </div>
  )
}

function Tips({ items }: { items: string[] }) {
  if (!items.length) return null
  return (
    <ul className="space-y-1.5 text-[12.5px] leading-snug text-[var(--sp-text-2)]">
      {items.map((t) => (
        <li key={t} className="flex gap-2">
          <span className="mt-[7px] size-1 shrink-0 rounded-full bg-[var(--sp-accent-hi)]" aria-hidden />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  )
}

/** Photo advice for a large figure (constellation or pattern) with the user's camera and telescope. */
function wideFieldTips(span: Span, h: Hardware, optics: OpticsReadout): string[] {
  const cam = cameraFor(h)
  const camName = cam.own ? 'your camera' : 'a full-frame camera'
  const fit = lensFor(span, cam.w, cam.h)
  const out: string[] = []
  if (fit.fisheye || fit.maxFocalMm == null) out.push(`It spans more than any ordinary lens covers on ${camName}: use a fisheye or an all-sky panorama.`)
  else {
    const lens = [...COMMON_LENSES].reverse().find((l) => l <= fit.maxFocalMm!) ?? null
    if (lens) {
      const t = npfSeconds(2.8, cam.pixel, lens, span.dec)
      out.push(
        `Fits in one frame on ${camName} with a lens up to ${fmt(fit.maxFocalMm)} mm, for example ${lens === 85 || lens === 8 ? 'an' : 'a'} ${lens} mm. On a fixed tripod at f/2.8, keep exposures under about ${fmt(t, t < 10 ? 1 : 0)} s so stars stay round (NPF rule${cam.own ? '' : ', 5.9 µm pixels'}).`,
      )
    } else out.push(`Fits in one frame on ${camName} only with a lens of ${fmt(fit.maxFocalMm)} mm or wider.`)
  }
  if (optics.kind === 'imaging') {
    const [c, r] = mosaicFor(span, optics.fovWidthDeg, optics.fovHeightDeg)
    if (c * r === 1) out.push(`Your telescope’s field (${fmt(optics.fovWidthDeg, 1)}° × ${fmt(optics.fovHeightDeg, 1)}°) takes it in one frame.`)
    else if (c * r <= 60) out.push(`With your telescope (${fmt(optics.fovWidthDeg, 1)}° × ${fmt(optics.fovHeightDeg, 1)}° field) it is a ${c} × ${r} mosaic, ${c * r} panels with 15% overlap.`)
    else out.push(`Far larger than your telescope’s ${fmt(optics.fovWidthDeg, 1)}° field: photograph the whole figure with a camera lens and use the telescope for the objects inside it.`)
  } else out.push('Constellations are far larger than a telescope’s view: take them in by eye or with binoculars, and use the telescope for the objects inside.')
  out.push('A soft-focus or diffusion filter makes the bright stars swell, so the figure stands out from the fainter ones.')
  return out
}

function starTips(f: StarFacts, h: Hardware, optics: OpticsReadout): string[] {
  const out: string[] = []
  const s = f.star
  if (optics.kind === 'imaging') {
    const t = npfSeconds(optics.focalRatio, h.pixelUm, h.focalLengthMm, s.dec)
    out.push(`Untracked with your telescope, stars at this declination start to trail after about ${t < 1 ? fmt(t, 2) : fmt(t, 1)} s (NPF rule): track or guide for anything longer.`)
  }
  if (s.mag <= 2.2) out.push('Bright enough to focus on: put a Bahtinov mask on it, or zoom live view to the star, then move to your real target.')
  if (s.bv >= 1.2 || s.bv <= -0.05)
    out.push(`Its ${colourName(s.bv).toLowerCase()} color shows best in short exposures or slightly out of focus; long exposures burn the core white.`)
  if (s.mag <= 1) out.push('Very bright: it may cause halos or diffraction spikes in frames with fainter targets, so leave it just outside the frame when you can.')
  return out
}

export function SkyInfoSheet({
  id,
  ctx,
  onOpen,
  onCenter,
  onPlan,
  onClose,
}: {
  id: string
  ctx: SkyInfoContext
  onOpen: (id: string) => void
  onCenter: (ra: number, dec: number, fovDeg: number) => void
  onPlan: (id: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  const [kind, key] = id.split(':', 2) as ['star' | 'con' | 'ast', string]

  const subject = useMemo(() => {
    if (kind === 'star') {
      const f = starFacts(Number(key))
      if (!f) return null
      const con = f.con ? CONSTELLATION_FACTS.get(f.con) : null
      const span = con ? figureSpan(con.lines) : null
      return {
        title: f.display,
        subtitle: [con ? `Star in ${con.name}` : 'Star', f.properName ? f.bayer : null, f.flamsteed, `HIP ${f.hip}`, f.hd ? `HD ${f.hd}` : null].filter(Boolean).join(' · '),
        ra: f.star.ra,
        dec: f.star.dec,
        chart: { ra: span?.ra ?? f.star.ra, dec: span?.dec ?? f.star.dec, field: span ? Math.min(110, Math.max(span.w, span.h) * 1.35 + 6) : 30, lines: (con?.lines ?? []) as readonly Poly[], ring: [f.star.ra, f.star.dec] as const },
        fov: 25,
        wiki: starWikiTitles(f.hip).length > 0,
        star: f,
        span: null as Span | null,
        noun: 'This star',
      }
    }
    if (kind === 'con') {
      const c = CONSTELLATION_FACTS.get(key)
      if (!c) return null
      const span = figureSpan(c.lines)
      return {
        title: c.name,
        subtitle: `Constellation · ${c.id} · stars named “… ${c.genitive}”`,
        ra: span.ra,
        dec: span.dec,
        chart: { ra: span.ra, dec: span.dec, field: Math.min(120, Math.max(span.w, span.h) * 1.3 + 6), lines: c.lines as readonly Poly[], ring: null },
        fov: Math.min(100, Math.max(25, Math.max(span.w, span.h) * 1.4)),
        wiki: true,
        star: null,
        span,
        noun: 'Its centre',
      }
    }
    const a = ASTERISMS.find((x) => x.id === key)
    if (!a) return null
    const span = figureSpan(a.lines)
    const cons = a.cons.map((c) => CONSTELLATION_FACTS.get(c)?.name).filter(Boolean)
    return {
      title: a.name,
      subtitle: `Star pattern (asterism)${cons.length ? ` in ${cons.length > 2 ? `${cons.slice(0, -1).join(', ')} and ${cons.at(-1)}` : cons.join(' and ')}` : ''}`,
      ra: span.ra,
      dec: span.dec,
      chart: { ra: span.ra, dec: span.dec, field: Math.min(120, Math.max(span.w, span.h) * 1.5 + 8), lines: a.lines, ring: null },
      fov: Math.min(100, Math.max(20, Math.max(span.w, span.h) * 1.5)),
      wiki: !!ASTERISM_WIKI[a.name],
      star: null,
      span,
      noun: 'It',
    }
  }, [kind, key])

  const { load, retry } = useWiki(id, !!subject?.wiki)
  const vis = useMemo(() => (subject ? visibilityOf(subject.ra, subject.dec, ctx, subject.noun) : null), [subject, ctx])
  const altNow = useMemo(() => {
    if (!subject) return -90
    return horToAltAz(rotate(eqjToHorMatrix(ctx.viewingTime, ctx.obs), eqjVector(subject.ra, subject.dec))).alt
  }, [subject, ctx.viewingTime, ctx.obs])

  if (!subject || !vis) return null
  const info = load.state === 'ok' ? load.info : null
  const close = () => ref.current?.close()
  const go = (next: string) => {
    close()
    onOpen(next)
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="sp-info-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && close()}
      className="sp-sheet m-auto max-h-[calc(100dvh-24px)] w-[min(460px,calc(100vw-24px))] overflow-x-hidden overflow-y-auto rounded-2xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel)] p-0 text-[var(--sp-text)] shadow-[0_30px_80px_-20px_rgb(0_0_0_/_0.9)]"
    >
      {/* Sticks to the top, so a long card can always be closed. */}
      <div className="sticky top-0 z-10 flex h-0 justify-end">
        <button type="button" onClick={close} aria-label="Close" className="sp-btn sp-btn-icon mt-3 mr-3 shrink-0 backdrop-blur-md">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <div className="relative aspect-[2/1] w-full overflow-hidden bg-[var(--sp-panel-2)]">
        <MiniSkyChart ra={subject.chart.ra} dec={subject.chart.dec} fieldDeg={subject.chart.field} lines={subject.chart.lines} ring={subject.chart.ring} label={`Star chart of ${subject.title}`} />
      </div>

      <div className="p-4 sm:p-5">
        <h2 id="sp-info-title" className="text-[19px] font-semibold tracking-[-0.01em]">
          {subject.title}
        </h2>
        <p className="text-[12.5px] text-[var(--sp-text-3)]">{subject.subtitle}</p>

        <div
          className="mt-3 flex items-start gap-2.5 rounded-xl border px-3 py-2.5"
          style={{
            borderColor: vis.up ? 'color-mix(in srgb, var(--sp-good) 40%, transparent)' : 'color-mix(in srgb, var(--sp-warn) 40%, transparent)',
            background: vis.up ? 'color-mix(in srgb, var(--sp-good) 9%, transparent)' : 'color-mix(in srgb, var(--sp-warn) 8%, transparent)',
          }}
        >
          <span className="mt-0.5" style={{ color: vis.up ? 'var(--sp-good)' : 'var(--sp-warn)' }}>
            {vis.up ? <Check className="size-4" aria-hidden /> : <Clock className="size-4" aria-hidden />}
          </span>
          <div className="min-w-0 text-[13px]">
            <p className="font-medium">{vis.headline}</p>
            <p className="mt-0.5 text-[12px] text-[var(--sp-text-2)]">{vis.detail}</p>
          </div>
        </div>

        {subject.star && <StarBody f={subject.star} ctx={ctx} onOpen={go} />}
        {kind === 'con' && <ConstellationBody id={key} span={subject.span!} ctx={ctx} onOpen={go} />}
        {kind === 'ast' && <AsterismBody id={key} span={subject.span!} ctx={ctx} onOpen={go} />}

        {subject.wiki && (
          <Section title="From Wikipedia">
            {load.state === 'loading' && (
              <div className="space-y-2" aria-busy="true">
                <div className="sp-skeleton h-3 w-full rounded" />
                <div className="sp-skeleton h-3 w-11/12 rounded" />
                <div className="sp-skeleton h-3 w-4/5 rounded" />
              </div>
            )}
            {info && (
              <div className="flex gap-3">
                {info.image && (
                  <Image src={info.image.src} alt="" width={info.image.width} height={info.image.height} sizes="88px" className="h-auto w-[88px] shrink-0 self-start rounded-md" />
                )}
                <p className="line-clamp-6 text-[13px] leading-relaxed text-[var(--sp-text-2)]">{info.extract}</p>
              </div>
            )}
            {load.state === 'idle' && <p className="text-[12.5px] text-[var(--sp-text-3)]">No Wikipedia article found for it.</p>}
            {load.state === 'error' && (
              <p className="flex items-center gap-2 text-[12.5px] text-[var(--sp-text-2)]">
                Couldn’t load the summary ({load.message}).
                <button type="button" className="sp-btn sp-btn-sm" onClick={retry}>
                  <RotateCw className="size-3.5" aria-hidden /> Retry
                </button>
              </p>
            )}
          </Section>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-2 gap-y-3 max-sm:flex-row-reverse">
          {info ? (
            <a href={info.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[12px] text-[var(--sp-text-3)] underline-offset-2 hover:text-[var(--sp-text-2)] hover:underline">
              Wikipedia (CC BY-SA) <ExternalLink className="size-3" aria-hidden />
            </a>
          ) : (
            <span className="text-[11px] text-[var(--sp-text-3)]">Catalog: d3-celestial / Hipparcos</span>
          )}
          <span className="flex gap-2 max-sm:w-full max-sm:*:flex-1">
            <button
              type="button"
              className="sp-btn sp-btn-sm"
              disabled={altNow < -5}
              onClick={() => {
                onCenter(subject.ra, subject.dec, subject.fov)
                close()
              }}
            >
              <Crosshair className="size-3.5" aria-hidden />
              Center in sky
            </button>
            <button
              type="button"
              className="sp-btn sp-btn-sm sp-btn-primary"
              onClick={() => {
                onPlan(id)
                close()
              }}
            >
              <Frame className="size-3.5" aria-hidden />
              Frame it
            </button>
          </span>
        </div>
      </div>
    </dialog>
  )
}

function StarBody({ f, ctx, onOpen }: { f: StarFacts; ctx: SkyInfoContext; onOpen: (id: string) => void }) {
  const s = f.star
  const temp = temperatureFromBV(s.bv)
  const near = deepSkyNear(s.ra, s.dec, 8).filter((x) => x.d.name !== f.display).slice(0, 6)
  const con = f.con ? CONSTELLATION_FACTS.get(f.con) : null
  return (
    <>
      <Facts
        rows={[
          ['Brightness', <>mag {fmt(s.mag, 2)}</>],
          ['Rank', <>{ordinal(f.brightnessRank)} brightest of {fmt(STARS.length)} on this map</>],
          ['Color', <>{colourName(s.bv)} · B–V {fmt(s.bv, 2)}</>],
          ['Surface temp.', <>≈ {fmt(Math.round(temp / 100) * 100)} K <span className="text-[var(--sp-text-3)]">from color</span></>],
          ['Position (J2000)', <>RA {raText(s.ra * 15)} · Dec {decText(s.dec)}</>],
          ['Best evenings', bestEveningMonth(s.ra)],
        ]}
      />
      <Section title="Photographing it">
        <Tips items={starTips(f, ctx.hardware, ctx.optics)} />
      </Section>
      {near.length > 0 && (
        <Section title="Targets nearby">
          <Chips items={near.map(({ d, sep }) => ({ id: d.id, label: d.name !== d.id ? `${d.name}` : d.id, meta: `${fmt(sep, 1)}°` }))} onOpen={onOpen} />
        </Section>
      )}
      {con && (
        <Section title="Constellation">
          <Chips items={[{ id: `con:${con.id}`, label: con.name }]} onOpen={onOpen} />
        </Section>
      )}
    </>
  )
}

function ConstellationBody({ id, span, ctx, onOpen }: { id: string; span: Span; ctx: SkyInfoContext; onOpen: (id: string) => void }) {
  const c = CONSTELLATION_FACTS.get(id)!
  const stars = brightestIn(id, 6)
  const dso = deepSkyIn(id)
  const patterns = asterismsIn(id)
  return (
    <>
      <Facts
        rows={[
          ['Area', <>{fmt(c.area)} sq. deg · {ordinal(c.areaRank)} of 88</>],
          ['Figure spans', <>{fmt(span.w)}° × {fmt(span.h)}°</>],
          ['Stars to the eye', <>{fmt(nakedEyeCount(id))} <span className="text-[var(--sp-text-3)]">to mag 6.5</span></>],
          ['Best evenings', bestEveningMonth(span.ra)],
        ]}
      />
      <Section title="Photographing it">
        <Tips items={wideFieldTips(span, ctx.hardware, ctx.optics)} />
      </Section>
      {stars.length > 0 && (
        <Section title="Brightest stars">
          <Chips items={stars.map((s) => ({ id: `star:${s.hip}`, label: s.display, meta: fmt(s.star.mag, 1) }))} onOpen={onOpen} />
        </Section>
      )}
      {patterns.length > 0 && (
        <Section title="Star patterns">
          <Chips items={patterns.map((a) => ({ id: `ast:${a.id}`, label: a.name }))} onOpen={onOpen} />
        </Section>
      )}
      {dso.length > 0 && (
        <Section title={`Deep-sky objects in ${c.name}`}>
          <Chips items={dso.slice(0, 16).map((d) => ({ id: d.id, label: d.name !== displayId(d.id) ? `${displayId(d.id)} ${d.name}` : d.name, meta: (d.label ?? TYPE_LABEL[d.type])?.split(' ')[0] }))} onOpen={onOpen} />
          {dso.length > 16 && (
            <p className="mt-2 text-[12px] text-[var(--sp-text-3)]">
              The 16 brightest of {dso.length.toLocaleString('en-US')}. Find the rest in Search, or in All targets with the brightness set to any.
            </p>
          )}
        </Section>
      )}
    </>
  )
}

function AsterismBody({ id, span, ctx, onOpen }: { id: string; span: Span; ctx: SkyInfoContext; onOpen: (id: string) => void }) {
  const a = ASTERISMS.find((x) => x.id === id)!
  // The catalogue stars at the pattern's corners.
  const members = useMemo(() => {
    const seen = new Set<number>()
    const out: StarFacts[] = []
    for (const [ra, dec] of a.lines.flat()) {
      let best: { hip: number; d: number } | null = null
      for (const s of STARS) {
        if (!s.hip || Math.abs(s.dec - dec) > 0.15) continue
        let dra = Math.abs(s.ra - ra) * 15
        if (dra > 180) dra = 360 - dra
        const d = Math.hypot(dra * Math.cos((dec * Math.PI) / 180), s.dec - dec)
        if (d < 0.15 && (!best || d < best.d)) best = { hip: s.hip, d }
      }
      if (best && !seen.has(best.hip)) {
        seen.add(best.hip)
        const f = starFacts(best.hip)
        if (f) out.push(f)
      }
    }
    return out.sort((x, y) => x.star.mag - y.star.mag)
  }, [a])
  return (
    <>
      <Facts
        rows={[
          ['Spans', <>{fmt(span.w)}° × {fmt(span.h)}°</>],
          ['Stars', <>{members.length}</>],
          ['Brightest', members[0] ? <>{members[0].display} · mag {fmt(members[0].star.mag, 1)}</> : '—'],
          ['Best evenings', bestEveningMonth(span.ra)],
        ]}
      />
      <Section title="Photographing it">
        <Tips items={wideFieldTips(span, ctx.hardware, ctx.optics)} />
      </Section>
      {members.length > 0 && (
        <Section title="Its stars">
          <Chips items={members.slice(0, 10).map((s) => ({ id: `star:${s.hip}`, label: s.display, meta: fmt(s.star.mag, 1) }))} onOpen={onOpen} />
        </Section>
      )}
      <Section title="Constellations">
        <Chips items={a.cons.map((c) => ({ id: `con:${c}`, label: CONSTELLATION_FACTS.get(c)?.name ?? c }))} onOpen={onOpen} />
      </Section>
    </>
  )
}

