'use client'
// Store products that can take a place in the train. Built for a long list: search, narrow, then pick.
import { useMemo, useState } from 'react'
import type { TrainAnalysis } from '@/lib/astronomy/backfocus'
import type { TrainState } from '@/lib/backfocus/catalog'
import { fixed, signed } from '@/lib/backfocus/records'
import {
  SPEC_LABEL, applySpec, fitOf, isInTrain, lengthOf, loadStoreSpecs, searchSpecs, specAction, trainIsFull,
  type Fit, type SpecKind, type StoreSpec,
} from '@/lib/backfocus/store-specs'
import { updateTrain } from '@/lib/backfocus/train-store'
import { Drawer, Select } from './fields'

const PAGE = 20
const FIT_TEXT: Record<Fit, string> = { match: 'Thread matches', mismatch: 'Needs an adapter', unknown: 'Thread not checked' }
const KINDS = Object.keys(SPEC_LABEL) as SpecKind[]

function Results({ specs, state, analysis }: { specs: StoreSpec[]; state: TrainState; analysis: TrainAnalysis }) {
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<SpecKind | ''>('')
  const [fitsOnly, setFitsOnly] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const [picked, setPicked] = useState<string | null>(null)
  const present = useMemo(() => new Set(specs.map((s) => s.kind)), [specs])
  const found = useMemo(() => searchSpecs(specs, state, { query, kind: kind || undefined, fitsOnly }), [specs, state, query, kind, fitsOnly])
  /** Any new search starts from the top of the list. */
  const narrow = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setShown(PAGE)
    setPicked(null)
  }
  return (
    <>
      <div className="bf-find">
        <span className="bf-stack">
          <label htmlFor="bf-find-q" className="bf-field-label">Search by name, maker or thread</label>
          <input id="bf-find-q" type="search" className="bf-input" autoComplete="off" value={query} onChange={(e) => narrow(setQuery)(e.target.value)} />
        </span>
        <Select showLabel label="Part" value={kind} onChange={(v) => narrow(setKind)(v as SpecKind | '')}>
          <option value="">All parts</option>
          {KINDS.filter((k) => present.has(k)).map((k) => <option key={k} value={k}>{SPEC_LABEL[k]}</option>)}
        </Select>
        <label className="bf-check">
          <input type="checkbox" checked={fitsOnly} onChange={(e) => narrow(setFitsOnly)(e.target.checked)} />
          <span>Matching threads only</span>
        </label>
      </div>
      <p className="bf-help" role="status">
        {picked
          ? `${picked} is in the train. Difference: ${analysis.deltaMm === null ? 'unknown until every length is filled in' : `${signed(analysis.deltaMm)} mm`}.`
          : `${found.length} of ${specs.length} products.`}
      </p>
      {found.length === 0 && <p>Nothing matches. Try fewer words, or show all parts.</p>}
      <ul className="bf-found">
        {found.slice(0, shown).map((p) => {
          const fit = fitOf(p, state)
          const mm = lengthOf(p, state)
          const used = isInTrain(p, state)
          const action = specAction(p, state)
          const label = used ? 'In train' : action === 'swap' ? 'Swap in' : 'Add'
          return (
            <li key={p.handle}>
              <span className="bf-found-name">{p.title}</span>
              <span>{SPEC_LABEL[p.kind]}</span>
              <span className={mm === null ? undefined : 'bf-n'}>{mm === null ? 'Length not listed' : `${fixed(mm)} mm`}</span>
              <span data-fit={fit}>{p.kind === 'filter' ? '' : FIT_TEXT[fit]}</span>
              {/* One button in both states, so keyboard focus survives a swap. */}
              <button
                type="button" className="bf-btn" aria-disabled={used || undefined} disabled={!used && action === 'add' && p.kind !== 'filter' && trainIsFull(state)}
                aria-label={`${p.title}: ${label}`}
                onClick={() => {
                  if (used) return
                  updateTrain((s) => applySpec(s, p))
                  setPicked(p.title)
                }}
              >
                {label}
              </button>
            </li>
          )
        })}
      </ul>
      {found.length > shown && <button type="button" className="bf-btn" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, found.length - shown)} more</button>}
    </>
  )
}

export function SpecDrawer({ state, analysis }: { state: TrainState; analysis: TrainAnalysis }) {
  const [specs, setSpecs] = useState<StoreSpec[] | 'idle' | 'loading' | 'failed'>('idle')
  const load = () => {
    if (specs !== 'idle' && specs !== 'failed') return
    setSpecs('loading')
    loadStoreSpecs().then(setSpecs, () => setSpecs('failed'))
  }
  return (
    <Drawer title="Compatible specifications" hint="Find parts from the MaxonOptics catalog" onOpen={load}>
      {(specs === 'loading' || specs === 'idle') && <p>Reading the catalog.</p>}
      {specs === 'failed' && <p>The catalog did not load. <button type="button" className="bf-link" onClick={load}>Try again</button></p>}
      {Array.isArray(specs) && (specs.length === 0 ? <p>No listed product publishes spacing figures yet.</p> : <Results specs={specs} state={state} analysis={analysis} />)}
    </Drawer>
  )
}
