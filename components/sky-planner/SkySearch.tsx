'use client'
// Find anything in the sky, A to Z: planets, the Moon, every curated target plus the 12,000+ OpenNGC objects, named and Bayer stars,
// all 88 constellations and the well-known star patterns. Typing searches names and designations
// ("Betelgeuse", "alpha ori", "58 Ori", "HIP 27989", "M42"); with an empty box it browses by kind.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { RotationMatrix } from 'astronomy-engine'
import { Search, X } from 'lucide-react'
import { DEEP_SKY, TYPE_LABEL } from '@/lib/astronomy/catalog'
import { eqjVector, horToAltAz, rotate } from '@/lib/astronomy/ephemeris'
import type { ScoredTarget } from '@/lib/astronomy/scoring'
import { coordId, formatCoords, parseCoords } from '@/lib/astronomy/coords'
import { loadOpenNgc, NGC_LABEL, ngcDisplay, ngcId, type NgcObject } from '@/lib/astronomy/openngc'
import { ASTERISMS, CONSTELLATION_FACTS, bayerSpelled, figureSpan, starFacts } from '@/lib/astronomy/sky-index'
import { STARS } from '@/lib/astronomy/star-catalog'

type Kind = 'solar' | 'deep' | 'star' | 'con' | 'ast' | 'coord'
interface Entry {
  id: string
  name: string
  detail: string
  kind: Kind
  ra: number
  dec: number
  /** brightness, lower first, for ordering */
  mag: number
  /** normalised search text */
  text: string
}

const GREEK_RE = /[αβγδεζηθικλμνξοπρστυφχψω]/g
export function normalise(s: string): string {
  return s
    .replace(GREEK_RE, (g) => ` ${bayerSpelled(g)?.toLowerCase() ?? g} `)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function buildStatic(): Entry[] {
  const out: Entry[] = []
  for (const c of CONSTELLATION_FACTS.values()) {
    const span = figureSpan(c.lines)
    out.push({ id: `con:${c.id}`, name: c.name, detail: `Constellation · ${c.id}`, kind: 'con', ra: span.ra, dec: span.dec, mag: 0, text: normalise(`${c.name} ${c.id} ${c.genitive}`) })
  }
  for (const a of ASTERISMS) {
    const span = figureSpan(a.lines)
    const cons = a.cons.map((c) => CONSTELLATION_FACTS.get(c)?.name ?? c)
    out.push({ id: `ast:${a.id}`, name: a.name, detail: `Star pattern · ${cons.slice(0, 3).join(', ')}`, kind: 'ast', ra: span.ra, dec: span.dec, mag: 0, text: normalise(`${a.name} asterism ${cons.join(' ')}`) })
  }
  for (const d of DEEP_SKY) {
    const con = CONSTELLATION_FACTS.get(d.constellation)?.name ?? d.constellation
    out.push({
      id: d.id,
      name: d.name !== d.id ? d.name : d.id,
      detail: `${TYPE_LABEL[d.type] ?? 'Deep sky'}${d.name !== d.id ? ` · ${d.id}` : ''} · ${con}`,
      kind: 'deep',
      ra: d.ra,
      dec: d.dec,
      mag: d.mag,
      text: normalise(`${d.name} ${d.id} ${d.id.replace(/^M(\d+)$/, 'messier $1')} ${TYPE_LABEL[d.type] ?? ''} ${con}`),
    })
  }
  for (const s of STARS) {
    if (!s.hip) continue
    const f = starFacts(s.hip)
    if (!f || (!f.properName && !f.bayer && !f.flamsteed)) continue
    const abbr = f.con ?? ''
    const bayerShort = f.bayer ? `${f.bayer.split(' ')[0]} ${abbr}` : ''
    out.push({
      id: `star:${s.hip}`,
      name: f.display,
      detail: `Star · mag ${s.mag.toFixed(1)}${f.properName && f.bayer ? ` · ${f.bayer}` : ''}`,
      kind: 'star',
      ra: s.ra,
      dec: s.dec,
      mag: s.mag,
      text: normalise(`${f.properName ?? ''} ${f.bayer ?? ''} ${bayerShort} ${f.flamsteed ?? ''} ${f.flamsteed ? `${f.flamsteed.split(' ')[0]} ${abbr}` : ''} hip ${s.hip} ${f.hd ? `hd ${f.hd}` : ''}`),
    })
  }
  return out
}

let STATIC: Entry[] | null = null
let NGC_ENTRIES: Entry[] | null = null

/** OpenNGC objects that aren't already curated targets (matched by designation or Messier number). */
function buildNgc(list: readonly NgcObject[]): Entry[] {
  const key = (x: string) => x.replace(/\s+/g, '')
  const curated = new Set(DEEP_SKY.map((d) => key(d.id)))
  const out: Entry[] = []
  for (const o of list) {
    if (curated.has(key(o.name)) || o.other.some((x) => curated.has(key(x)))) continue
    const con = CONSTELLATION_FACTS.get(o.con)?.name ?? o.con
    const display = ngcDisplay(o)
    out.push({
      id: ngcId(o),
      name: display,
      detail: `${NGC_LABEL[o.kind]}${display !== o.name ? ` · ${o.name}` : ''}${o.mag != null ? ` · mag ${o.mag.toFixed(1)}` : ''} · ${con}`,
      kind: 'deep',
      ra: o.ra,
      dec: o.dec,
      mag: o.mag ?? 99,
      text: normalise(`${o.name} ${key(o.name)} ${o.common.join(' ')} ${o.other.join(' ')} ${o.other.map(key).join(' ')} ${NGC_LABEL[o.kind]} ${con}`),
    })
  }
  return out
}

const TABS: { key: Kind | 'all'; label: string }[] = [
  { key: 'con', label: 'Constellations' },
  { key: 'star', label: 'Named stars' },
  { key: 'ast', label: 'Star patterns' },
  { key: 'deep', label: 'Deep sky' },
  { key: 'solar', label: 'Planets' },
]

function score(e: Entry, q: string, tokens: string[]): number {
  const name = normalise(e.name)
  if (name === q) return 0
  if (name.startsWith(q)) return 1
  // Every word typed must match: a whole word scores best, then the start of a word, then (for 3+
  // letters) anywhere inside one, so "alpha ori" finds α Orionis before α Canis Majoris.
  const words = e.text.split(' ')
  let total = 2
  for (const t of tokens) {
    if (words.includes(t)) continue
    if (words.some((w) => w.startsWith(t))) total += 0.4
    else if (t.length >= 3 && e.text.includes(t)) total += 1.2
    else return Infinity
  }
  return total + (e.kind === 'star' ? 0.1 : 0)
}

export function SkySearch({
  targets,
  eqjToHor,
  onGo,
  onClose,
}: {
  targets: readonly ScoredTarget[]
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
        NGC_ENTRIES ??= buildNgc(list)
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

  const all = useMemo(() => {
    STATIC ??= buildStatic()
    const solar: Entry[] = targets
      .filter((t) => t.type === 'planet' || t.type === 'moon')
      .map((t) => ({ id: t.id, name: t.name, detail: t.type === 'moon' ? 'Moon' : 'Planet', kind: 'solar' as const, ra: t.ra ?? 0, dec: t.dec ?? 0, mag: t.mag, text: normalise(`${t.name} ${t.type}`) }))
    return [...solar, ...STATIC, ...(ngc ?? [])]
  }, [targets, ngc])

  const altOf = useMemo(() => {
    const solar = new Map(targets.filter((t) => t.type === 'planet' || t.type === 'moon').map((t) => [t.id, t.altNow]))
    return (e: Entry) => solar.get(e.id) ?? horToAltAz(rotate(eqjToHor, eqjVector(e.ra, e.dec))).alt
  }, [targets, eqjToHor])

  const results = useMemo(() => {
    const q = normalise(query)
    let list: Entry[]
    if (q) {
      const tokens = q.split(' ')
      list = all
        .map((e) => ({ e, s: score(e, q, tokens) }))
        .filter((x) => x.s < Infinity)
        .sort((a, b) => a.s - b.s || a.e.mag - b.e.mag)
        .map((x) => x.e)
    } else {
      // Browsing deep sky lists the curated targets and NGC/IC objects to mag 9; typing searches all.
      list = all.filter((e) => e.kind === tab && (tab !== 'star' || e.name.charCodeAt(0) > 64) && (tab !== 'deep' || !e.id.startsWith('ngc:') || e.mag <= 9))
      if (tab === 'star') list = list.filter((e) => !/^\d|^HIP /.test(e.name) && !/^[α-ω]/.test(e.name))
      list.sort((a, b) => (tab === 'solar' ? a.mag - b.mag : a.name.localeCompare(b.name)))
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
          TABS.map((t) => (
            <button key={t.key} type="button" className="sp-chip-link" aria-pressed={tab === t.key} onClick={() => (setTab(t.key as Kind), setActive(0))} style={tab === t.key ? { borderColor: 'var(--sp-accent)', background: 'color-mix(in srgb, var(--sp-accent) 16%, var(--sp-panel-2))' } : undefined}>
              {t.label}
            </button>
          ))}
        {query && <span className="text-[12px] text-[var(--sp-text-3)]">{results.length === 60 ? '60+' : results.length} found</span>}
        {!query && tab === 'deep' && ngc && <span className="text-[12px] text-[var(--sp-text-3)]">Listing objects to mag 9. Type a name or number to search all {ngc.length.toLocaleString('en-US')}.</span>}
        {!ngc && !ngcFailed && <span className="text-[12px] text-[var(--sp-text-3)]">Loading 12,000+ NGC and IC objects…</span>}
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
