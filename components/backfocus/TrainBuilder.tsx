'use client'
import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Plus, SlidersHorizontal, X } from 'lucide-react'
import {
  describePort, roundMm, type Finding, type FindingCode, type Gender, type GlassMethod, type Joint, type LengthBasis, type OpticalTrain, type PartKind, type Port,
  type ThreadName, type TrainAnalysis,
} from '@/lib/astronomy/backfocus'
import {
  CATALOG, CUSTOM, KIND_LABEL, MAX_GLASS, MAX_SLOTS, MIDDLE_KINDS, STARTERS, addSlot, defaultHost, findCorrector, findFilter, findPart, moveSlot, newUid, removeSlot, starterState,
  type GlassState, type SlotState, type StarterId, type TrainState,
} from '@/lib/backfocus/catalog'
import { LIMITS, THREADS, matchStarter } from '@/lib/backfocus/permalink'
import { signed } from '@/lib/backfocus/records'
import { updateTrain } from '@/lib/backfocus/train-store'
import { letter } from './BenchSchematic'
import { Choice, NumField, Select, TextField, Unverified } from './fields'

const patchSlot = (uid: string, patch: Partial<SlotState>) =>
  updateTrain((s) =>
    uid === 'corrector' ? { ...s, corrector: { ...s.corrector, ...patch } } : { ...s, slots: s.slots.map((x) => (x.uid === uid ? { ...x, ...patch } : x)) },
  )
const patchGlass = (uid: string, patch: Partial<GlassState>) =>
  updateTrain((s) => ({ ...s, glass: s.glass.map((g) => (g.uid === uid ? { ...g, ...patch } : g)) }))
/** Choosing another item starts clean: overrides belonged to the old part. */
const chooseItem = (slot: SlotState, item: string) => {
  const next: SlotState = { uid: slot.uid, kind: slot.kind, item, ...(slot.notes ? { notes: slot.notes } : {}) }
  updateTrain((s) => (slot.kind === 'corrector' ? { ...s, corrector: next } : { ...s, slots: s.slots.map((x) => (x.uid === slot.uid ? next : x)) }))
}

const THREAD_LABEL: Partial<Record<ThreadName, string>> = { BOLT: 'Bolted face', OTHER: 'Other' }

function PortEditor({ label, value, onChange }: { label: string; value: Port; onChange: (p: Port) => void }) {
  return (
    <div className="bf-port">
      <Select showLabel label={`${label} thread`} value={value.thread ?? ''} onChange={(v) => onChange({ ...value, thread: (v || null) as ThreadName | null })}>
        <option value="">Unknown</option>
        {THREADS.map((t) => <option key={t} value={t}>{THREAD_LABEL[t] ?? t}</option>)}
      </Select>
      <Select showLabel label={`${label} gender`} value={value.gender ?? ''} onChange={(v) => onChange({ ...value, gender: (v || null) as Gender | null })}>
        <option value="">Unknown</option>
        <option value="male">Male</option>
        <option value="female">Female</option>
      </Select>
    </div>
  )
}

interface RowProps {
  slot: SlotState
  index: number
  name: string
  specMm: number | null
  measuredMm: number | null
  /** null where there is no telescope-side thread to describe (corrector, shims) */
  front: Port | null
  /** null for the camera and for shims */
  rear: Port | null
  unverified: boolean
  joint: Joint | undefined
  findings: Finding[]
  canUp: boolean
  canDown: boolean
  dragging: boolean
  onMove: (dir: -1 | 1, byPointer: boolean) => void
  onRemove: () => void
  onGrab: (e: React.PointerEvent<HTMLElement>) => void
}

function PartRow({ slot, index, name, specMm, measuredMm, front, rear, unverified, joint, findings, canUp, canDown, dragging, onMove, onRemove, onGrab }: RowProps) {
  const [open, setOpen] = useState(false)
  const isCorrector = slot.kind === 'corrector'
  const inPlace = isCorrector || slot.kind === 'camera'
  const kind = KIND_LABEL[slot.kind]
  const source = isCorrector ? findCorrector(slot.item) : findPart(slot.item)
  const options = isCorrector ? CATALOG.correctors : CATALOG.parts.filter((x) => x.kind === slot.kind)
  const overridden = slot.specMm !== undefined && slot.item !== CUSTOM
  const gap = measuredMm !== null && specMm !== null ? roundMm(measuredMm - specMm) : null
  const detailId = `detail-${slot.uid}`
  return (
    <li className="bf-row" data-uid={slot.uid} data-dragging={dragging || undefined}>
      {joint && (
        <p className="bf-joint" data-result={joint.result}>
          <span>{describePort(joint.rear)} to {describePort(joint.front)}</span>
          {joint.result === 'thread-mismatch' && <strong>Threads do not match</strong>}
          {joint.result === 'gender-clash' && <strong>Same gender on both sides</strong>}
        </p>
      )}
      <div className="bf-row-main">
        <div className="bf-row-key">
          {inPlace ? <span className="bf-grip" /> : (
            <span className="bf-grip" data-live onPointerDown={onGrab} aria-hidden title="Drag to reorder"><GripVertical size={14} strokeWidth={1.5} /></span>
          )}
          <span className="bf-n">{letter(index)}</span>
        </div>
        <div className="bf-row-part">
          <span className="bf-kind">{kind}{unverified && <> <Unverified /></>}{overridden && <> <button type="button" className="bf-link" onClick={() => patchSlot(slot.uid, { specMm: undefined })}>Restore published</button></>}</span>
          <Select label={`${kind}, position ${letter(index)}`} value={slot.item} onChange={(item) => chooseItem(slot, item)}>
            {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            <option value={CUSTOM}>{slot.item === CUSTOM && slot.name ? slot.name : `Custom ${kind.toLowerCase()}`}</option>
          </Select>
        </div>
        <div className="bf-cell">
          <span className="bf-cell-label" aria-hidden>{isCorrector ? 'Working distance' : 'Spec'}</span>
          <NumField
            digits={2} placeholder="unknown" value={specMm} max={LIMITS.lengthMm}
            label={`${isCorrector ? 'Working distance' : 'Spec length'} of ${name}`} onChange={(v) => patchSlot(slot.uid, { specMm: v })}
          />
        </div>
        <div className="bf-cell">
          {!isCorrector && (
            <>
              <span className="bf-cell-label" aria-hidden>Caliper</span>
              <NumField digits={2} placeholder="none" value={measuredMm} max={LIMITS.lengthMm} label={`Caliper reading of ${name}`} onChange={(v) => patchSlot(slot.uid, { measuredMm: v })} />
            </>
          )}
        </div>
        <div className="bf-cell bf-cell-gap">
          {gap !== null && (
            <>
              <span className="bf-cell-label">Variance</span>
              <span className="bf-n">{signed(gap)}</span>
            </>
          )}
          {gap === null && !isCorrector && <span className="bf-n bf-cell-none" aria-hidden>–</span>}
        </div>
        <div className="bf-row-actions">
          <button type="button" className="bf-icon" aria-expanded={open} aria-controls={detailId} aria-label={`Threads, notes and source for ${name}`} title="Threads, notes and source" onClick={() => setOpen(!open)}>
            <SlidersHorizontal size={15} strokeWidth={1.5} />
          </button>
          {!inPlace && (
            <>
              <button type="button" className="bf-icon" data-act="up" disabled={!canUp} aria-label={`Move ${name} toward the telescope`} title="Move toward the telescope" onClick={(e) => onMove(-1, e.detail > 0)}>
                <ArrowUp size={15} strokeWidth={1.5} />
              </button>
              <button type="button" className="bf-icon" data-act="down" disabled={!canDown} aria-label={`Move ${name} toward the camera`} title="Move toward the camera" onClick={(e) => onMove(1, e.detail > 0)}>
                <ArrowDown size={15} strokeWidth={1.5} />
              </button>
              <button type="button" className="bf-icon" aria-label={`Remove ${name}`} title="Remove" onClick={onRemove}>
                <X size={15} strokeWidth={1.5} />
              </button>
            </>
          )}
        </div>
      </div>
      {findings.map((f) => <p key={f.code} className="bf-row-finding" data-severity={f.severity}>{f.text}</p>)}
      <div className="bf-reveal" data-open={open} id={detailId} inert={!open}>
        <div>
          <div className="bf-detail">
            <TextField label="Name" max={LIMITS.name} placeholder={source?.name ?? `Custom ${kind.toLowerCase()}`} value={slot.name ?? ''} onChange={(v) => patchSlot(slot.uid, { name: v || undefined })} />
            <TextField label="Notes" max={LIMITS.notes} value={slot.notes ?? ''} onChange={(v) => patchSlot(slot.uid, { notes: v || undefined })} />
            {front && <PortEditor label="Telescope-side" value={front} onChange={(p) => patchSlot(slot.uid, { front: p })} />}
            {rear && <PortEditor label="Camera-side" value={rear} onChange={(p) => patchSlot(slot.uid, { rear: p })} />}
            {isCorrector && (
              <div>
                <NumField label="Seat offset" showLabel="Seat offset from the maker’s datum" min={-LIMITS.seatMm} max={LIMITS.seatMm} placeholder="0" value={slot.seatOffsetMm} onChange={(v) => patchSlot(slot.uid, { seatOffsetMm: v })} />
                <p className="bf-help">Positive if your first part seats closer to the camera than the maker’s datum.</p>
              </div>
            )}
            <p className="bf-source">
              {source ? (
                <>
                  {'datum' in source && <>Measured from: {source.datum}. </>}
                  Source: {source.url ? <a href={source.url} target="_blank" rel="noopener noreferrer">{source.source}</a> : source.source}.{source.note ? ` ${source.note}` : ''}
                </>
              ) : 'Entered by hand. A caliper reading settles the length.'}
            </p>
          </div>
        </div>
      </div>
    </li>
  )
}

const rowsOf = (list: HTMLElement) => [...list.querySelectorAll<HTMLElement>(':scope > [data-uid]')]

/** Rows glide to their new places after a pointer move. Keyboard moves are instant. */
function useRowGlide(order: string) {
  const list = useRef<HTMLOListElement>(null)
  const before = useRef<Map<string, number> | null>(null)
  useLayoutEffect(() => {
    const tops = before.current
    before.current = null
    if (!list.current || !tops || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    for (const row of rowsOf(list.current)) {
      row.getAnimations().forEach((a) => a.cancel())
      const was = tops.get(row.dataset.uid!)
      const shift = was === undefined ? 0 : was - row.getBoundingClientRect().top
      if (Math.abs(shift) > 1) row.animate([{ transform: `translateY(${shift}px)` }, { transform: 'none' }], { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' })
    }
  }, [order])
  /** Call just before a pointer-driven reorder. */
  const arm = () => {
    if (list.current) before.current = new Map(rowsOf(list.current).map((r) => [r.dataset.uid!, r.getBoundingClientRect().top]))
  }
  return { list, arm }
}

function AddPart({ full }: { full: boolean }) {
  const [choice, setChoice] = useState(`${CUSTOM}:spacer`)
  return (
    <div className="bf-add">
      <Select showLabel label="Add a part" value={choice} onChange={setChoice}>
        {MIDDLE_KINDS.map((k) => (
          <optgroup key={k} label={KIND_LABEL[k]}>
            {CATALOG.parts.filter((x) => x.kind === k).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            <option value={`${CUSTOM}:${k}`}>Custom {KIND_LABEL[k].toLowerCase()}</option>
          </optgroup>
        ))}
      </Select>
      <button
        type="button" className="bf-btn" disabled={full}
        onClick={() => {
          const [item, kind] = choice.split(':')
          updateTrain((s) => addSlot(s, item, kind as PartKind | undefined))
        }}
      >
        <Plus size={14} strokeWidth={1.5} aria-hidden /> Add before camera
      </button>
      {full && <p className="bf-help">A train holds up to {MAX_SLOTS} parts.</p>}
    </div>
  )
}

function GlassEditor({ state, train, analysis }: { state: TrainState; train: OpticalTrain; analysis: TrainAnalysis }) {
  return (
    <section aria-labelledby="glass-h" className="bf-glass-editor">
      <h3 id="glass-h">Filter glass</h3>
      {state.glass.length === 0 && <p className="bf-help">No glass counted. Add the filter you image through, because it changes the required length.</p>}
      <ul>
        {state.glass.map((g, i) => {
          const r = train.glass[i]
          const shift = analysis.glassShifts.find((x) => x.uid === g.uid)
          const source = findFilter(g.item)
          const finding = analysis.findings.find((f) => f.uid === g.uid)
          return (
            <li key={g.uid} data-off={!g.on || undefined}>
              <div className="bf-glass-row">
                <label className="bf-check">
                  <input type="checkbox" checked={g.on} onChange={(e) => patchGlass(g.uid, { on: e.target.checked })} />
                  <span>Fitted</span>
                </label>
                <Select showLabel label="Glass" value={g.item} onChange={(item) => patchGlass(g.uid, { item, name: undefined, thicknessMm: undefined, index: undefined })}>
                  {CATALOG.filters.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                  <option value={CUSTOM}>{g.item === CUSTOM && g.name ? g.name : 'Custom glass'}</option>
                </Select>
                <Select showLabel label="Position" value={g.host} onChange={(host) => patchGlass(g.uid, { host })}>
                  <option value="ahead">Ahead of the corrector</option>
                  {train.parts.map((p, k) => <option key={p.uid} value={p.uid}>In {letter(k + 1)}, {p.name}</option>)}
                </Select>
                <NumField showLabel="Thickness" label="Thickness" max={LIMITS.glassMm} placeholder="unknown" value={r.thicknessMm} onChange={(v) => patchGlass(g.uid, { thicknessMm: v })} />
                <NumField showLabel="Index n" label="Index" unit="" min={LIMITS.indexMin} max={LIMITS.indexMax} value={r.refractiveIndex} onChange={(v) => patchGlass(g.uid, { index: v })} />
                <button type="button" className="bf-icon" aria-label={`Remove ${r.name}`} title="Remove" onClick={() => updateTrain((s) => ({ ...s, glass: s.glass.filter((x) => x.uid !== g.uid) }))}>
                  <X size={15} strokeWidth={1.5} />
                </button>
              </div>
              <p className="bf-glass-note">
                {!g.on && 'Not counted.'}
                {g.on && shift && r.thicknessMm !== null && <>Moves focus back by <span className="bf-n">{shift.shiftMm.toFixed(3)} mm</span>. </>}
                {g.on && r.evidence !== 'manufacturer' && <><Unverified /> {source && g.thicknessMm === undefined ? `${source.source}.` : 'Thickness entered by hand.'}</>}
              </p>
              {finding && <p className="bf-row-finding" data-severity={finding.severity}>{finding.text}</p>}
            </li>
          )
        })}
      </ul>
      <div className="bf-foot">
        <button
          type="button" className="bf-btn" disabled={state.glass.length >= MAX_GLASS}
          onClick={() => updateTrain((s) => ({ ...s, glass: [...s.glass, { uid: newUid('g'), item: CATALOG.filters[0].id, host: defaultHost(s.slots), on: true }] }))}
        >
          <Plus size={14} strokeWidth={1.5} aria-hidden /> Add glass
        </button>
        <Choice<GlassMethod>
          legend="Glass shift" value={state.method} onChange={(method) => updateTrain((s) => ({ ...s, method }))}
          options={[{ value: 'exact', label: <>From index, <i>t</i>(<i>n</i> − 1)/<i>n</i></> }, { value: 'third', label: <>Rule of thumb, <i>t</i>/3</> }]}
        />
      </div>
    </section>
  )
}

/** Findings the row already shows in another form */
const SHOWN_ELSEWHERE: FindingCode[] = ['thread-mismatch', 'gender-clash']

export function TrainBuilder({ state, train, analysis }: { state: TrainState; train: OpticalTrain; analysis: TrainAnalysis }) {
  const [dragUid, setDragUid] = useState<string | null>(null)
  const starter = matchStarter(state)
  const [announcement, setAnnouncement] = useState('')
  const { list, arm } = useRowGlide(state.slots.map((s) => s.uid).join())

  /** Moving or removing a row takes the focused button out of the page for a moment; put focus back nearby. */
  const refocus = (uid: string, selectors: string[]) =>
    requestAnimationFrame(() => {
      const row = list.current?.querySelector(`[data-uid="${uid}"]`)
      for (const s of selectors) {
        const el = row?.querySelector<HTMLElement>(s)
        if (el) return el.focus()
      }
    })

  const grab = (uid: string) => (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || !e.isPrimary) return
    e.preventDefault()
    const pointer = e.pointerId
    setDragUid(uid)
    // The row clicks into place as the pointer crosses a neighbour's middle, like a detent.
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointer || !list.current) return
      const rows = rowsOf(list.current).slice(1)
      const from = rows.findIndex((r) => r.dataset.uid === uid)
      if (from < 0) return
      const middle = (r: HTMLElement) => r.getBoundingClientRect().top + r.offsetHeight / 2
      let to = from
      while (to > 0 && ev.clientY < middle(rows[to - 1])) to--
      while (to < rows.length - 2 && ev.clientY > middle(rows[to + 1])) to++
      if (to === from) return
      arm()
      updateTrain((s) => moveSlot(s, uid, to))
    }
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== pointer) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      setDragUid(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  const row = (slot: SlotState, index: number) => {
    const part = index === 0 ? null : train.parts[index - 1]
    const threaded = slot.kind !== 'shim'
    return (
      <PartRow
        key={slot.uid} slot={slot} index={index} name={part?.name ?? train.corrector.name}
        specMm={part ? part.specMm : train.corrector.nominalMm} measuredMm={part?.measuredMm ?? null}
        front={part && threaded ? part.front : null} rear={!threaded || slot.kind === 'camera' ? null : part ? part.rear : train.corrector.rear}
        unverified={analysis.unverified.includes(slot.uid)} joint={analysis.joints.find((j) => j.toUid === slot.uid)}
        findings={analysis.findings.filter((f) => f.uid === slot.uid && !SHOWN_ELSEWHERE.includes(f.code))}
        canUp={index > 1} canDown={index < state.slots.length - 1} dragging={dragUid === slot.uid}
        onMove={(dir, byPointer) => {
          if (byPointer) arm()
          updateTrain((s) => moveSlot(s, slot.uid, index - 1 + dir))
          setAnnouncement(`${part?.name} is now position ${letter(index + dir)}.`)
          const [same, other] = dir < 0 ? ['up', 'down'] : ['down', 'up']
          refocus(slot.uid, [`[data-act="${same}"]:not(:disabled)`, `[data-act="${other}"]:not(:disabled)`, 'select'])
        }}
        onRemove={() => {
          const next = state.slots[index]
          updateTrain((s) => removeSlot(s, slot.uid))
          setAnnouncement(`${part?.name} removed.`)
          refocus(next.uid, ['select'])
        }}
        onGrab={grab(slot.uid)}
      />
    )
  }

  return (
    <section className="bf-builder" aria-labelledby="train-h">
      <div className="bf-section-head">
        <h2 id="train-h">Optical train</h2>
        <Select showLabel label="Start from an example" value={starter ?? ''} onChange={(v) => v && updateTrain(() => starterState(v as StarterId))} className="bf-starter">
          {starter === null && <option value="">Your own train</option>}
          {STARTERS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </Select>
      </div>
      <div className="bf-row-main bf-row-head" aria-hidden>
        <span /><span>Corrector to sensor</span><span>Spec</span><span>Caliper</span><span className="bf-cell-gap">Variance</span><span />
      </div>
      <ol ref={list} className="bf-rows" data-dragging={dragUid !== null || undefined}>
        {row(state.corrector, 0)}
        {state.slots.map((s, i) => row(s, i + 1))}
      </ol>
      <p className="bf-help">Variance is your caliper reading minus the spec. It appears once a part has both.</p>
      <p className="sr-only" role="status">{announcement}</p>
      <div className="bf-foot">
        <AddPart full={state.slots.length >= MAX_SLOTS} />
        <Choice<LengthBasis>
          legend="Lengths used" value={state.basis} onChange={(basis) => updateTrain((s) => ({ ...s, basis }))}
          options={[{ value: 'measured', label: 'Caliper where measured' }, { value: 'spec', label: 'Spec only' }]}
        />
      </div>
      <GlassEditor state={state} train={train} analysis={analysis} />
    </section>
  )
}
