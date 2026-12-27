'use client'
// First-visit walkthrough. A spotlight ring follows each part of the dashboard while a small card
// explains it; the highlighted controls stay usable, and "try it" steps advance once you do the
// thing (drag the sky, tap the object, star or constellation it points at, move the time slider).
// Shown once per browser: the basics, then the rest for whoever asks. Replayable from "Replay guide".
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useHiddenFeatures } from '@/lib/sky-planner/features'
import { SOLAR_TABS } from './SolarSystemSheet'
import { TELESCOPE_TABS } from './TelescopeSheet'
import { ArrowLeft, ArrowRight, Check, LocateFixed } from 'lucide-react'

const KEY = 'maxon.skyPlanner.tour.v1'

/** A real object that is up right now, for the "tap something" step. */
export interface TourFocus {
  name: string
  /** e.g. "planet", "galaxy" */
  kind: string
  alt: number
  az: number
  /** Field of view to show it with, and how far below it to aim (keeps it clear of the card) */
  fov: number
  drop: number
}

/** How the guide moves the sky view and finds an object on screen. */
export interface TourSky {
  /** Turn the sky view to it */
  reveal: (f: TourFocus) => void
  /** Its current viewport position, or null when it is out of view */
  locate: (f: TourFocus) => { x: number; y: number } | null
}

type TryKind = 'drag' | 'input' | 'tap'

/** Things the guide can point at in the sky, picked from what is actually up for this user. */
export interface TourFocuses {
  object: TourFocus | null
  star: TourFocus | null
  con: TourFocus | null
}
type FocusKey = keyof TourFocuses

interface Step {
  anchor: string
  title: string
  body: string
  /** Advance automatically once the user does this on the highlighted element. */
  try?: { hint: string; event: TryKind }
  /** Point at one of the focus objects in the sky */
  point?: FocusKey
  /** Skipped when the visitor has hidden all of these parts */
  parts?: string[]
}

/** The guide opens with the few things everybody needs; the rest is there for whoever asks. */
type TourPart = 'basics' | 'more'

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
const compass = (az: number) => COMPASS[Math.round((((az % 360) + 360) % 360) / 45) % 8]

function buildSteps({ object: focus, star, con }: TourFocuses, hidden: ReadonlySet<string>): Record<TourPart, Step[]> {
  // Touch screens have no "/" key or scroll wheel; phones open the card from the lists.
  const touch = window.matchMedia('(pointer: coarse)').matches
  const oneColumn = !window.matchMedia('(min-width: 1024px)').matches
  const steps: Record<TourPart, (Step | null)[]> = {
    basics: [
      {
        anchor: 'sky',
        title: 'This is your sky tonight',
        body: 'Real stars, constellations, planets and the Moon for your place and time, with the forecast clouds and your light pollution. Zoom in and fainter galaxies, nebulae and clusters appear.',
        try: { hint: touch ? 'Try it: drag to look around, pinch to zoom.' : 'Try it: drag to look around, scroll or pinch to zoom.', event: 'drag' },
      },
      focus
        ? {
            anchor: 'sky',
            point: 'object',
            title: `Tap ${focus.name}`,
            body: `${focus.name} is up right now, ${Math.round(focus.alt)}° high in the ${compass(focus.az)}. Tap anything in the sky for a photo, how hard it is to photograph, and why you can see it.`,
            try: { hint: `Tap the marked ${focus.kind}.`, event: 'tap' },
          }
        : {
            anchor: 'sky',
            title: 'Tap anything to learn about it',
            body: 'Tap a circled target, a fainter ringed object once you zoom in, a planet or the Moon for a photo, how hard it is to photograph, and why you can (or can’t) see it right now.',
          },
      {
        anchor: 'time',
        title: 'Move through the night',
        body: 'Slide to any time from dusk to dawn. The sky, the rankings and the advice all follow, and the map keeps your target in view. For another night, use the date at the top of the map: your target stays.',
        try: { hint: 'Try it: drag the slider.', event: 'input' },
      },
      {
        anchor: 'targets',
        title: 'What to look at',
        body: '“Tonight’s best” ranks the showpieces for your sky and gear. “All targets” lists about 15,000 more. ' + (oneColumn ? 'Tap one to open its card.' : 'Click one to choose it.'),
      },
      {
        anchor: 'conditions',
        title: 'Tonight’s conditions',
        body: 'Darkness, the Moon, the live forecast and dew risk' + (hidden.has('gusts-rain') ? '' : ', with one line that says go or no-go once cloud, wind gusts and rain are weighed') + '. Flagged hours are too cloudy; pick any hour to jump to it. Afterwards, the weather scorecard tells you how far to trust it.',
      },
      {
        anchor: 'path',
        parts: ['plan-path'],
        title: 'One step after another',
        body: 'That’s how a night comes together. This bar takes you through it: pick a target, frame it, find the best time, plan the photos, put it on your list, set up at the telescope, and look back afterwards. Each window has a button to the next step, and what you set travels along. Wherever a number is unclear, open “What do these mean?” under it.',
      },
    ],
    more: [
      star
        ? {
            anchor: 'sky',
            point: 'star',
            title: `Every star has a story: tap ${star.name}`,
            body: `Its name and catalog numbers, color and temperature, when it is highest, how long you can expose before it trails with your gear, and targets nearby.`,
            try: { hint: `Tap the marked star.`, event: 'tap' },
          }
        : null,
      con
        ? {
            anchor: 'sky',
            point: 'con',
            title: `Constellations too: tap ${con.name}`,
            body: 'Tap a constellation’s name or lines to see its size, the camera lens that fits it, its brightest stars, star patterns like the Big Dipper, and the targets inside it.',
            try: { hint: 'Tap the marked name.', event: 'tap' },
          }
        : null,
      {
        anchor: 'search',
        title: 'Find anything, A to Z',
        body: 'Search every star, constellation, star pattern and planet, and about 15,000 galaxies, nebulae and clusters, by name or designation (“Vega”, “alpha Lyr”, “M31”, “Sharpless 101”), or browse the lists. Type coordinates (“05h35m -05°23′”) to frame a comet or anything else.' + (touch ? '' : ' Press / to open it.'),
      },
      {
        anchor: 'targets',
        title: 'Narrow the list down',
        body: '“All targets” says why each object isn’t visible now and when it will be. Pick a constellation, a sort order, or more filters: catalog, size, hours up, distance from the Moon, and what fits your frame.',
      },
      {
        anchor: 'plan',
        title: 'Frame it with your gear',
        body: 'Plan frames anything, from a planet to a whole constellation, with your telescope, binoculars or a camera lens. Big targets get a mosaic with as many panels and as much overlap as you choose; the Moon and planets open close up, as NASA photos at their real tilt and phase, with Barlow and crop choices, a video plan and a check for color blur. ' + (touch ? 'Pinch to zoom and drag to look around' : 'Scroll to zoom and drag to look around') + ' the whole sky; one button brings you back. Then come tonight’s window, the meridian flip time, a chart of the best time with the Moon, the forecast and your light pollution counted in, and the best nights this month: tap one to plan it.',
      },
      {
        anchor: 'layers', parts: ['layers'],
        title: 'Lines, names and your own horizon',
        body: 'Choose what the map draws: constellations, their official borders, grids, comets or satellites. Draw my horizon takes the trees and roofs around you, or a horizon file from N.I.N.A., and every list, time and chart then counts only what clears them.',
      },
      {
        anchor: hidden.has('plan-path') ? 'list' : 'step-list',
        parts: ['my-list'],
        title: 'Plan the whole night',
        body: 'Add targets to My list and it works out when each one gets its turn, in the best order, around bad weather and moonlight, and away from the meridian flip where it can. With a camera it makes room for your photos, darks and flats. Then send it to N.I.N.A., ASIAIR or SharpCap, print it, put it in your calendar or share a link. “Clear list” empties it for the next night. Projects count your hours per filter over several nights.',
      },
      {
        anchor: hidden.has('plan-path') ? 'telescope' : 'step-telescope',
        parts: TELESCOPE_TABS.map((t) => t.feature),
        title: 'Outside, beside the mount',
        body: 'A live countdown to your next target, meridian flip and dawn; where the pole star belongs in your polar scope, north or south; a good star to focus on; and star hops for finding things by hand. It opens at the time your target has on My list.',
      },
      {
        anchor: 'solar',
        parts: SOLAR_TABS.map((t) => t.feature),
        title: 'What moves through the sky',
        body: 'Comets and asteroids your gear can reach, updated daily from NASA; the Sun’s best hours, with filter safety first; and how likely a satellite trail is, hour by hour. Comets, asteroids and satellites are on the sky map too, and the Sun while it is up: tap one for its card, with a real picture where there is one, whether you can see it now, and a button to frame it.',
      },
      { anchor: 'simulator', parts: ['simulator'], title: 'Try a different sky', body: 'See what a darker site, a full Moon or a clear night would change.' },
      { anchor: 'gear', parts: ['help'], title: 'What would help tonight', body: 'If something would improve this target with your setup, it shows here with the reason and what to try first for free. When nothing would, it says so. Hide any you don’t need.' },
      { anchor: 'setups', title: 'Your gear and places', body: 'Keep several telescopes and observing places and switch with one tap. The same menu opens your gear in the store, to see what fits it. A backup file moves everything to another device.' },
      { anchor: 'edit', title: 'Make it yours', body: 'Change your location, time or equipment here. You can also pick your place on a map of light pollution.' },
      { anchor: 'features', title: 'Keep only what you use', body: 'Hide the parts you don’t need, or pick Just the basics. Everything can come back here.' },
    ],
  }
  const shown = (list: (Step | null)[]) => list.filter((x): x is Step => !!x && !(x.parts?.length && x.parts.every((p) => hidden.has(p))))
  return { basics: shown(steps.basics), more: shown(steps.more) }
}

const listeners = new Set<() => void>()
function readSeen(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1'
  } catch {
    return true // storage blocked: don't nag on every visit
  }
}
/** true/false once hydrated; null during SSR. */
export function useTourSeen(): boolean | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    readSeen,
    () => null,
  )
}
function markSeen() {
  try {
    window.localStorage.setItem(KEY, '1')
  } catch {}
  for (const l of listeners) l()
}

type Rect = { top: number; left: number; width: number; height: number }
type Pt = { x: number; y: number }

export function Tour({ onDone, onMore, focus, sky }: { onDone: () => void; /** the visitor asked for the rest: keep the guide open */ onMore: () => void; focus: TourFocuses; sky: TourSky }) {
  // Freeze the objects for the whole tour so the text doesn't change under the user.
  const hidden = useHiddenFeatures()
  const [parts] = useState(() => buildSteps(focus, hidden))
  const [part, setPart] = useState<TourPart>('basics')
  const steps = parts[part]
  const focusRef = useRef(focus)
  const skyRef = useRef(sky)
  useEffect(() => {
    focusRef.current = focus
    skyRef.current = sky
  }, [focus, sky])
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const [pt, setPt] = useState<Pt | null>(null)
  const [tried, setTried] = useState(false)
  const [vw, setVw] = useState({ w: 1200, h: 800 })
  const [cardH, setCardH] = useState(190)
  const cardRef = useRef<HTMLDivElement>(null)
  const step = steps[i]
  const last = i === steps.length - 1

  const finish = () => {
    markSeen()
    onDone()
  }
  const go = (n: number) => {
    setTried(false)
    if (n >= steps.length) finish()
    else setI(Math.max(0, n))
  }

  const showMore = () => {
    // The basics are done, so leaving halfway through the rest doesn't bring the guide back.
    markSeen()
    onMore()
    setTried(false)
    setPart('more')
    setI(0)
  }

  // Bring the anchor into view, then track its box (and the pointed object) every frame.
  useLayoutEffect(() => {
    const el = document.querySelector<HTMLElement>(`[data-tour="${step?.anchor}"]`)
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // A section taller than the screen starts at its heading, not somewhere in its middle.
    el.scrollIntoView({ block: el.offsetHeight > window.innerHeight * 0.9 ? 'start' : 'center', behavior: reduce ? 'auto' : 'smooth' })
    const key = step.point
    const target = key ? focusRef.current[key] : null
    if (target) skyRef.current.reveal(target)
    let raf = 0
    let last = ''
    let lastPt = ''
    const tick = () => {
      const r = el.getBoundingClientRect()
      const k = `${r.top | 0},${r.left | 0},${r.width | 0},${r.height | 0},${window.innerWidth},${window.innerHeight}`
      if (k !== last) {
        last = k
        setRect({ top: r.top, left: r.left, width: r.width, height: r.height })
        setVw({ w: window.innerWidth, h: window.innerHeight })
      }
      const p = target ? skyRef.current.locate(target) : null
      const pk = p ? `${Math.round(p.x)},${Math.round(p.y)}` : ''
      if (pk !== lastPt) {
        lastPt = pk
        setPt(p)
      }
      const h = cardRef.current?.offsetHeight
      if (h) setCardH((prev) => (Math.abs(prev - h) > 1 ? h : prev))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      setPt(null)
    }
  }, [step])

  useEffect(() => {
    cardRef.current?.focus({ preventScroll: true })
  }, [step])

  // "Try it" steps advance once the user actually does the thing.
  useEffect(() => {
    const t = step?.try
    const el = document.querySelector<HTMLElement>(`[data-tour="${step?.anchor}"]`)
    if (!t || !el) return
    let start: Pt | null = null
    let timer = 0
    const done = (delay = 900) => {
      if (timer) return
      setTried(true)
      timer = window.setTimeout(() => go(i + 1), delay)
    }
    if (t.event === 'tap') {
      // The tap opens the object card; move on once it has been opened and closed again.
      let opened = false
      const iv = window.setInterval(() => {
        const open = !!document.querySelector('dialog[open]')
        if (open && !opened) {
          opened = true
          setTried(true)
        } else if (!open && opened) {
          window.clearInterval(iv)
          done(250)
        }
      }, 150)
      return () => {
        window.clearInterval(iv)
        window.clearTimeout(timer)
      }
    }
    const down = (e: PointerEvent) => (start = { x: e.clientX, y: e.clientY })
    const up = (e: PointerEvent) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 24) done()
      start = null
    }
    const wheel = () => done()
    const input = () => done()
    if (t.event === 'drag') {
      el.addEventListener('pointerdown', down)
      window.addEventListener('pointerup', up)
      el.addEventListener('wheel', wheel, { passive: true })
    } else el.addEventListener('input', input)
    return () => {
      window.clearTimeout(timer)
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('input', input)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') finish()
      else if (e.key === 'ArrowRight') go(i + 1)
      else if (e.key === 'ArrowLeft') go(i - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!step) return null
  const pad = 6
  const ring = rect && {
    top: Math.max(4, rect.top - pad),
    left: Math.max(4, rect.left - pad),
    width: Math.min(vw.w - 8, rect.width + pad * 2),
    height: Math.min(vw.h - 8, rect.height + pad * 2),
  }
  const cardW = Math.min(340, vw.w - 24)
  let top = vw.h - cardH - 16
  let left = (vw.w - cardW) / 2
  if (ring) {
    left = Math.min(Math.max(12, ring.left + ring.width / 2 - cardW / 2), vw.w - cardW - 12)
    if (step.point) {
      // Keep the card in the half of the sky away from the object it points at.
      const visTop = Math.max(12, ring.top)
      const visBottom = Math.min(vw.h - 12, ring.top + ring.height)
      const mid = (visTop + visBottom) / 2
      top = pt && pt.y < mid ? visBottom - cardH - 12 : visTop + 12
      if (pt && Math.abs(pt.x - (left + cardW / 2)) < cardW / 2 + 30 && Math.abs(pt.y - (top + cardH / 2)) < cardH / 2 + 30) {
        left = pt.x < vw.w / 2 ? Math.min(vw.w - cardW - 12, pt.x + 60) : Math.max(12, pt.x - cardW - 60)
      }
    } else if (ring.top + ring.height + 14 + cardH < vw.h) top = ring.top + ring.height + 14
    else if (ring.top - 14 - cardH > 0) top = ring.top - 14 - cardH
    else top = Math.min(vw.h - cardH - 16, ring.top + ring.height - cardH - 16)
  }
  top = Math.max(12, Math.min(vw.h - cardH - 12, top))
  const focusNow = step.point ? focus[step.point] : null

  return (
    <>
      {ring && <div className="sp-tour-ring" style={ring} aria-hidden />}
      {pt && focusNow && (
        <div className="sp-tour-point" style={{ left: pt.x, top: pt.y }} aria-hidden>
          <span className="sp-tour-pulse" />
          <span className="sp-tour-tag" data-side={pt.x > vw.w - 180 ? 'left' : 'right'}>
            {focusNow.name}
          </span>
        </div>
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-label={`${part === 'more' ? 'More of the guide' : 'Guide'}, step ${i + 1} of ${steps.length}: ${step.title}`}
        tabIndex={-1}
        className="sp-tour-card rounded-xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel)] p-4 shadow-[0_24px_60px_-16px_rgb(0_0_0_/_0.9)] outline-none"
        style={{ top, left, width: cardW }}
      >
        <div className="flex items-center justify-between">
          <span className="sp-num text-[11px] tracking-[0.08em] text-[var(--sp-text-3)] uppercase">
            {i + 1} / {steps.length}
          </span>
          <button type="button" className="-m-2 p-2 text-[12px] text-[var(--sp-text-3)] hover:text-[var(--sp-text-2)] pointer-coarse:-m-3 pointer-coarse:p-3" onClick={finish}>
            Skip guide
          </button>
        </div>
        <h2 className="mt-1.5 text-[15px] font-semibold">{step.title}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-[var(--sp-text-2)]">{step.body}</p>
        {step.try && (
          <p className="mt-2 flex items-center gap-1.5 text-[12.5px]" style={{ color: tried ? 'var(--sp-good)' : 'var(--sp-accent-hi)' }} aria-live="polite">
            {tried ? (
              <>
                <Check className="size-3.5" aria-hidden /> {step.try.event === 'tap' ? 'That’s it. Close the card to carry on.' : 'Nice, that’s it.'}
              </>
            ) : (
              step.try.hint
            )}
          </p>
        )}
        {!pt && focusNow && (
          <button type="button" className="sp-btn sp-btn-sm mt-2" onClick={() => sky.reveal(focusNow)}>
            <LocateFixed className="size-3.5" aria-hidden />
            Show me {focusNow.name}
          </button>
        )}
        {part === 'basics' && last && parts.more.length > 0 && (
          <p className="mt-2 text-[12.5px] text-[var(--sp-text-3)]">
            Those are the basics. <button type="button" className="text-[var(--sp-accent-hi)] underline underline-offset-2 pointer-coarse:py-2" onClick={showMore}>Show me the rest</button> now, or any time with Replay guide.
          </p>
        )}
        <div className="mt-3 flex items-center justify-between">
          <div className="flex gap-1" aria-hidden>
            {steps.map((_, k) => (
              <span key={k} className="h-1 rounded-full transition-[width,background-color] duration-200" style={{ width: k === i ? 14 : 5, background: k <= i ? 'var(--sp-accent)' : 'var(--sp-border-strong)' }} />
            ))}
          </div>
          <div className="flex gap-1.5">
            {i > 0 && (
              <button type="button" className="sp-btn sp-btn-sm sp-btn-ghost" onClick={() => go(i - 1)} aria-label="Previous step">
                <ArrowLeft className="size-3.5" aria-hidden />
              </button>
            )}
            <button type="button" className="sp-btn sp-btn-sm sp-btn-primary" onClick={() => go(i + 1)}>
              {last ? 'Done' : 'Next'}
              {!last && <ArrowRight className="size-3.5" aria-hidden />}
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
