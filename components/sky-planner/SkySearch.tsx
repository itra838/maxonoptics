'use client'
// Find anything in the sky, A to Z: planets, the Moon, every curated target plus about 15,000 catalogue objects, named and Bayer stars,
// all 88 constellations and the well-known star patterns. Typing searches names and designations
// ("Betelgeuse", "alpha ori", "58 Ori", "HIP 27989", "M42"); with an empty box it browses by kind.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Observer, RotationMatrix } from 'astronomy-engine'
import { Search, X } from 'lucide-react'
import { eqjVector, horToAltAz, rotate } from '@/lib/astronomy/ephemeris'
import type { ScoredTarget } from '@/lib/astronomy/scoring'
import { coordId, formatCoords, parseCoords } from '@/lib/astronomy/coords'
import { smallBodyAt } from '@/lib/astronomy/small-bodies'
import { useFeature } from '@/lib/sky-planner/features'
import { sunPlace } from '@/lib/astronomy/sun-day'
import { useSmallBodies } from './use-small-bodies'
import { loadOpenNgc } from '@/lib/astronomy/openngc'
import { buildNgc, buildStatic, normalise, searchSky, withNames, type Entry, type Kind } from '@/lib/astronomy/sky-search'

let STATIC: Entry[] | null = null
let NGC_ENTRIES: Entry[] | null = null

const TABS: { key: Kind | 'all'; label: string }[] = [
  { key: 'con', label: 'Constellations' },
  { key: 'star', label: 'Named stars' },
  { key: 'ast', label: 'Star patterns' },
  { key: 'deep', label: 'Deep sky' },
  { key: 'solar', label: 'Planets' },
  { key: 'visitor', label: 'Sun and comets' },
]

export function SkySearch({
  targets,
  time,
  obs,
  eqjToHor,
  onGo,
  onClose,
}: {
  targets: readonly ScoredTarget[]
  /** the viewing time and place, for comets and asteroids */
  time: Date
  obs: Observer
  eqjToHor: RotationMatrix
  onGo: (id: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<Kind>('con')
  const [upOnly, setUpOnly] = useState(false)
  const [active, setActive] = useState(0)

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  // A phone's keyboard covers the page without resizing it: keep the whole list above it.
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const fit = () => ref.current?.style.setProperty('--sp-visible-h', `${Math.round(vv.height)}px`)
    fit()
    vv.addEventListener('resize', fit)
    return () => vv.removeEventListener('resize', fit)
  }, [])
  // The full NGC/IC list loads in the background the first time search opens.
  const [ngc, setNgc] = useState<Entry[] | null>(NGC_ENTRIES)
  const [ngcFailed, setNgcFailed] = useState(false)
  useEffect(() => {
    if (NGC_ENTRIES) return
    let stale = false
    loadOpenNgc().then(
      (list) => {
        if (!NGC_ENTRIES) {
          const { entries, also } = buildNgc(list)
          STATIC = withNames(STATIC ?? buildStatic(), also)
          NGC_ENTRIES = entries
        }
        if (!stale) setNgc(NGC_ENTRIES)
      },
      () => {
        if (!stale) setNgcFailed(true)
      },
    )
    return () => {
      stale = true
    }
  }, [])

  const showComets = useFeature('comets')
  const showSun = useFeature('sun')
  const small = useSmallBodies(showComets)
  const visitors = useMemo<Entry[]>(() => {
    const out: Entry[] = []
    if (showSun) {
      const s = sunPlace(time, obs)
      out.push({ id: 'sun', name: 'Sun', detail: 'Opens its best hours by day; certified filter only', kind: 'visitor', ...s, mag: -26.7, text: 'sun solar', keys: ['sun'] })
    }
    if (showComets)
      for (const b of small?.bodies ?? []) {
        const p = smallBodyAt(b, time, obs)
        out.push({ id: `${b.kind}:${b.name}`, name: b.name, detail: `${b.kind === 'comet' ? 'Comet' : 'Asteroid'} · about mag ${p.mag.toFixed(1)}`, kind: 'visitor', ra: p.ra, dec: p.dec, mag: p.mag, text: normalise(`${b.name} ${b.kind}`) })
      }
    return out
  }, [showComets, showSun, small, time, obs])
  const all = useMemo(() => {
    STATIC ??= buildStatic()
    const solar: Entry[] = targets
      .filter((t) => t.type === 'planet' || t.type === 'moon')
      .map((t) => ({ id: t.id, name: t.name, detail: t.type === 'moon' ? 'Moon' : 'Planet', kind: 'solar' as const, ra: t.ra ?? 0, dec: t.dec ?? 0, mag: t.mag, text: normalise(`${t.name} ${t.type}`) }))
    return [...solar, ...visitors, ...STATIC, ...(ngc ?? [])]
  }, [targets, ngc, visitors])

  const altOf = useMemo(() => {
    const solar = new Map(targets.filter((t) => t.type === 'planet' || t.type === 'moon').map((t) => [t.id, t.altNow]))
    return (e: Entry) => solar.get(e.id) ?? horToAltAz(rotate(eqjToHor, eqjVector(e.ra, e.dec))).alt
  }, [targets, eqjToHor])

  const results = useMemo(() => {
    const q = normalise(query)
    let list: Entry[]
    if (q) {
      list = searchSky(all, query)
    } else {
      // Browsing deep sky lists the curated targets and NGC/IC objects to mag 9; typing searches all.
      list = all.filter((e) => e.kind === tab && (tab !== 'star' || e.name.charCodeAt(0) > 64) && (tab !== 'deep' || !e.id.startsWith('ngc:') || e.mag <= 9))
      if (tab === 'star') list = list.filter((e) => !/^\d|^HIP /.test(e.name) && !/^[α-ω]/.test(e.name))
      list.sort((a, b) => (tab === 'solar' || tab === 'visitor' ? a.mag - b.mag : a.name.localeCompare(b.name)))
    }
    // Typed coordinates come first, so anything without a catalogue entry can still be framed.
    const c = query ? parseCoords(query) : null
    if (c) list = [{ id: coordId(c), name: formatCoords(c), detail: 'Coordinates · frame this point (comet, supernova, any object)', kind: 'coord', ra: c.ra, dec: c.dec, mag: -99, text: '' }, ...list]
    if (upOnly) list = list.filter((e) => altOf(e) > 0)
    return list.slice(0, q ? 60 : 400)
  }, [query, all, tab, upOnly, altOf])

  const close = () => ref.current?.close()
  const go = (e: Entry) => {
    close()
    onGo(e.id)
  }

  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  return (
    <dialog
      ref={ref}
      aria-label="Search the sky"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && close()}
      className="sp-sheet sp-sheet-search mx-auto mb-auto flex w-[min(560px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel)] p-0 text-[var(--sp-text)] shadow-[0_30px_80px_-20px_rgb(0_0_0_/_0.9)] [&:not([open])]:hidden"
    >
      <div className="flex items-center gap-2 border-b border-[var(--sp-border)] px-3">
        <Search className="size-4 shrink-0 text-[var(--sp-text-3)]" aria-hidden />
        <input
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((a) => Math.min(results.length - 1, a + 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => Math.max(0, a - 1))
            } else if (e.key === 'Enter' && results[active]) {
              e.preventDefault()
              go(results[active])
            }
          }}
          placeholder="Vega, Orion, M42, RA Dec…"
          aria-label="Search stars, constellations, patterns, deep-sky objects and planets"
          role="combobox"
          aria-expanded="true"
          aria-controls="sp-search-list"
          aria-activedescendant={results[active] ? `sp-sr-${active}` : undefined}
          className="sp-search-input h-12 min-w-0 flex-1 bg-transparent text-[15px] outline-none pointer-coarse:text-[16px] placeholder:text-[var(--sp-text-3)]"
        />
        <button type="button" onClick={close} aria-label="Close search" className="sp-btn sp-btn-icon">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--sp-border)] px-3 py-2">
        {!query &&
          TABS.filter((t) => t.key !== 'visitor' || showSun || showComets).map((t) => (
            <button key={t.key} type="button" className="sp-chip-link" aria-pressed={tab === t.key} onClick={() => (setTab(t.key as Kind), setActive(0))} style={tab === t.key ? { borderColor: 'var(--sp-accent)', background: 'color-mix(in srgb, var(--sp-accent) 16%, var(--sp-panel-2))' } : undefined}>
              {t.label}
            </button>
          ))}
        {query && <span className="text-[12px] text-[var(--sp-text-3)]">{results.length === 60 ? '60+' : results.length} found</span>}
        {!query && tab === 'deep' && ngc && <span className="text-[12px] text-[var(--sp-text-3)]">Listing objects to mag 9. Type a name or number to search all {ngc.length.toLocaleString('en-US')}.</span>}
        {!ngc && !ngcFailed && <span className="text-[12px] text-[var(--sp-text-3)]">Loading about 15,000 galaxies, nebulae and clusters…</span>}
        {ngcFailed && <span className="text-[12px] text-[var(--sp-text-3)]">The full NGC/IC list didn’t load; the main targets are still here.</span>}
        <label className="ml-auto flex cursor-pointer items-center pointer-coarse:min-h-9 gap-1.5 text-[12px] text-[var(--sp-text-2)]">
          <input type="checkbox" checked={upOnly} onChange={(e) => (setUpOnly(e.target.checked), setActive(0))} className="accent-[var(--sp-accent)]" />
          Up now only
        </label>
      </div>
      <ul ref={listRef} id="sp-search-list" role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {results.map((e, i) => {
          const alt = altOf(e)
          return (
            <li
              key={e.id}
              id={`sp-sr-${i}`}
              data-i={i}
              role="option"
              aria-selected={i === active}
              onMouseMove={() => i !== active && setActive(i)}
              onClick={() => go(e)}
              className="flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 aria-selected:bg-[color-mix(in_srgb,var(--sp-accent)_14%,transparent)]"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-medium">{e.name}</span>
                <span className="block text-[11.5px] text-[var(--sp-text-3)]">{e.detail}</span>
              </span>
              <span className="sp-num shrink-0 text-[11.5px]" style={{ color: alt > 0 ? 'var(--sp-good)' : 'var(--sp-text-3)' }}>
                {alt > 0 ? `Up ${Math.round(alt)}°` : 'Below horizon'}
              </span>
            </li>
          )
        })}
        {results.length === 0 && <li className="px-3 py-8 text-center text-[13px] text-[var(--sp-text-3)]">Nothing matches “{query}”{upOnly ? ' that is up now' : ''}.</li>}
      </ul>
    </dialog>
  )
}
