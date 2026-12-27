'use client'
import Link from 'next/link'
import { useId, useRef, useState } from 'react'
import { ChevronDown, Trash2 } from 'lucide-react'
import { goodFor } from '@/lib/store/browse'
import { findMissing } from '@/lib/store/advice'
import { searchItems } from '@/lib/store/facets'
import { check, spacing } from '@/lib/store/fit'
import { keySpecs, usd, type Design, type Extra, type Plate, type StoreItem } from '@/lib/store/item'
import { ownGear, type OwnGear } from '@/lib/store/own'
import { listHref } from '@/lib/store/parts-list'
import { rigFacts } from '@/lib/store/setups'
import { kindPlural } from '@/lib/store/sheet'
import { FitLabel } from './bits'
import { cartActions, loadCatalogue, rigActions, useCatalogue, useRig } from './client'
import { FromExplorer, PlanTonight } from './GearLink'
import { Drawing } from './Drawing'
import { SpacingTrain } from './SpacingTrain'

type OwnKind = 'scope' | 'mount' | 'camera'
const NUM = (v: FormDataEntryValue | null) => { const x = Number(String(v ?? '').trim()); return Number.isFinite(x) && x > 0 ? x : undefined }

function buildOwn(kind: OwnKind, f: FormData): OwnGear {
  const text = (k: string) => String(f.get(k) ?? '').trim()
  const o: StoreItem['o'] = {}
  const x: Extra = {}
  if (kind === 'scope') {
    Object.assign(o, { aperture_mm: NUM(f.get('aperture')), focal_length_mm: NUM(f.get('focal')), ota_weight_lbs: NUM(f.get('weight')) })
    if (o.aperture_mm && o.focal_length_mm) o.focal_ratio = Math.round((o.focal_length_mm / o.aperture_mm) * 10) / 10
    x.design = text('design') as Design
    if (text('plate')) x.dovetail = [text('plate') as Plate]
  } else if (kind === 'mount') {
    o.payload_with_cw_lbs = NUM(f.get('payload'))
    o.mount_drive = text('drive')
    x.manual = text('drive') === 'Manual'
    x.tripodIncluded = true
    if (text('saddle')) x.saddle = text('saddle') === 'both' ? ['Vixen', 'Losmandy'] : [text('saddle') as Plate]
  } else {
    o.cooling = text('cooling')
    o.camera_type = text('color')
    o.pixel_size_um = NUM(f.get('pixel'))
    o.flange_distance_mm = NUM(f.get('flange'))
    if (text('thread')) o.thread_interface = [text('thread')]
    const [w, h] = [NUM(f.get('sw')), NUM(f.get('sh'))]
    if (w && h) x.sensor = [w, h]
  }
  return ownGear({ handle: `own-${Date.now().toString(36)}`, title: text('title') || { scope: 'My telescope', mount: 'My mount', camera: 'My camera' }[kind], kind, o, x })
}

function Field({ label, name, hint, required, type = 'text', placeholder }: { label: string; name: string; hint?: string; required?: boolean; type?: string; placeholder?: string }) {
  const id = useId()
  return <div><label className="label" htmlFor={id}>{label}{hint && <span className="dim font-[500]"> {hint}</span>}</label><input id={id} name={name} className="field" required={required} type={type} step="any" min={type === 'number' ? '0.1' : undefined} inputMode={type === 'number' ? 'decimal' : undefined} maxLength={60} placeholder={placeholder} /></div>
}
function Choice({ label, name, options }: { label: string; name: string; options: [string, string][] }) {
  const id = useId()
  return <div><label className="label" htmlFor={id}>{label}</label><select id={id} name={name} className="field">{options.map(([v, l]) => <option key={l} value={v}>{l}</option>)}</select></div>
}

function OwnForm() {
  const [kind, setKind] = useState<OwnKind>('scope')
  const form = useRef<HTMLFormElement>(null)
  const plates: [string, string][] = [['', 'Not sure'], ['Vixen', 'Vixen (narrow)'], ['Losmandy', 'Losmandy (wide)']]
  return (
    <form ref={form} className="grid gap-4" onSubmit={(e) => { e.preventDefault(); rigActions.addOwn(buildOwn(kind, new FormData(e.currentTarget))); form.current?.reset() }}>
      <fieldset><legend className="label">What is it?</legend><div className="flex flex-wrap gap-2">{([['scope', 'Telescope'], ['mount', 'Mount'], ['camera', 'Camera']] as const).map(([v, l]) => <label key={v} className="opt"><input className="sr" type="radio" name="kind" checked={kind === v} onChange={() => setKind(v)} />{l}</label>)}</div></fieldset>
      <Field label="Name" name="title" placeholder="Orion 80ED" />
      <div key={kind} className="grid gap-4 sm:grid-cols-2">
        {kind === 'scope' && <>
          <Choice label="Design" name="design" options={[['refractor', 'Refractor'], ['flat-field', 'Flat-field or Petzval refractor'], ['newtonian', 'Newtonian on a mount'], ['dobsonian', 'Dobsonian'], ['sct', 'Schmidt-Cassegrain'], ['flat-sct', 'EdgeHD or other flat-field SCT'], ['maksutov', 'Maksutov'], ['rc', 'Ritchey-Chrétien']]} />
          <Choice label="Dovetail" name="plate" options={plates} />
          <Field label="Aperture" hint="mm" name="aperture" type="number" required /><Field label="Focal length" hint="mm" name="focal" type="number" required /><Field label="Weight with rings" hint="lb" name="weight" type="number" />
        </>}
        {kind === 'mount' && <>
          <Field label="Rated payload" hint="lb" name="payload" type="number" required />
          <Choice label="Drive" name="drive" options={[['Worm-Gear GEM', 'Equatorial GoTo'], ['Harmonic / Strain-Wave', 'Strain wave'], ['Star Tracker', 'Star tracker'], ['Alt-Az GoTo', 'Alt-az GoTo'], ['Manual', 'Manual']]} />
          <Choice label="Saddle" name="saddle" options={[...plates, ['both', 'Both']]} />
        </>}
        {kind === 'camera' && <>
          <Choice label="Cooling" name="cooling" options={[['TEC cooled', 'Cooled'], ['Uncooled', 'Uncooled']]} /><Choice label="Sensor" name="color" options={[['Color', 'Color'], ['Mono', 'Mono']]} />
          <Field label="Sensor width" hint="mm" name="sw" type="number" required /><Field label="Sensor height" hint="mm" name="sh" type="number" required />
          <Field label="Pixel size" hint="µm" name="pixel" type="number" required /><Field label="Thread to sensor" hint="mm, often 17.5" name="flange" type="number" />
          <Choice label="Front thread" name="thread" options={[['', 'Not sure'], ['M42x0.75', 'M42 (T2)'], ['M48x0.75', 'M48'], ['M54x0.75', 'M54']]} />
        </>}
      </div>
      <button type="submit" className="btn btn-line justify-self-start">Add it to my rig</button>
    </form>
  )
}

function Finder() {
  const [q, setQ] = useState('')
  const id = useId()
  const all = useCatalogue(q.length > 0)
  const { handles } = useRig()
  const hits = all ? searchItems(all, q, 6).filter((i) => !handles.includes(i.handle)) : []
  return (
    <div>
      <label htmlFor={id} className="label">Search for it</label>
      <input id={id} className="field" type="search" value={q} placeholder="Dobsonian" onFocus={() => { void loadCatalogue().catch(() => {}) }} onChange={(e) => setQ(e.target.value)} />
      <p className="sr" role="status">{q && all ? `${hits.length} found` : ''}</p>
      {q && all && (hits.length ? <ul className="mt-2">{hits.map((i) => <li key={i.handle} className="flex items-center justify-between gap-3 border-b border-[var(--line)] py-1.5"><span>{i.title}</span><button type="button" className="btn btn-line btn-sm" onClick={() => { rigActions.add(i.handle); setQ('') }}>Add<span className="sr"> {i.title}</span></button></li>)}</ul> : <p className="small dim mt-2">We don&apos;t sell that one. You can describe it below instead.</p>)}
    </div>
  )
}

/** A one-tap start: common first telescopes and mounts, with photos. */
function Starters() {
  const all = useCatalogue(true)
  const picks = all ? (['scope', 'smart', 'mount'] as const).flatMap((k) => all.filter((i) => i.kind === k && goodFor(i).includes('Beginners')).slice(0, k === 'scope' ? 4 : 2)) : []
  return (
    <div className="border-t border-[var(--line)] py-7">
      <h2 className="h-sec">What do you have?</h2>
      <p className="dim prose mt-2">Tap one to add it, or search for yours. You can add a telescope you are only thinking about, too.</p>
      <ul className="mt-5 grid min-h-[320px] grid-cols-2 content-start gap-4 sm:grid-cols-4">
        {picks.map((i) => <li key={i.handle}><button type="button" className="tile w-full text-left" onClick={() => rigActions.add(i.handle)}><span className="plate"><Drawing item={i} /></span><span><span className="sr">Add </span>{i.title}</span></button></li>)}
      </ul>
      <p className="mt-6">Don&apos;t own anything yet? <Link href="/choose" className="link">Let us help you choose</Link> or <Link href="/setups" className="link">see complete setups</Link>.</p>
    </div>
  )
}

const ORDER = ['scope', 'smart', 'solar-scope', 'mount', 'camera', 'corrector']
const rank = (i: StoreItem) => { const at = ORDER.indexOf(i.kind); return at < 0 ? 9 : at }

export function RigPage() {
  const rig = useRig()
  const items = [...rig.items].sort((a, b) => rank(a) - rank(b))
  const all = useCatalogue(rig.count > 0)
  const facts = rigFacts(items)
  const pairs = items.flatMap((a, k) => items.slice(k + 1).flatMap((b) => { const v = check(a, b); return v ? [{ a, b, v }] : [] }))
  const train = spacing(items)
  // Gear described by hand isn't sold here, so it has no line on the list.
  const lines = rig.items.flatMap((i) => { const v = i.variants.find((x) => x.stock.canBuy) ?? i.variants[0]; return v?.sku ? [{ sku: v.sku, quantity: 1 }] : [] })
  const owned = new Set(rig.own.map((o) => o.handle))
  const missing = all ? findMissing(items.filter((i) => !owned.has(i.handle)), all, items) : []
  return (
    <div className="grid gap-x-14 gap-y-10 pb-16 lg:grid-cols-[1fr_400px]">
      <div className="min-w-0">
        {rig.ready && <FromExplorer have={rig.items} />}
        {rig.count === 0 ? <Starters /> : !rig.ready ? <p className="dim border-t border-[var(--line)] py-8">Loading your gear</p> : (
          <>
            <ul className="border-t border-[var(--line)]">
              {items.map((i) => (
                <li key={i.handle} className="grid grid-cols-[84px_1fr_auto] items-center gap-4 border-b border-[var(--line)] py-3">
                  <span className="plate aspect-[4/3] rounded"><Drawing item={i} /></span>
                  <div className="min-w-0">{owned.has(i.handle) ? <p className="font-[600]">{i.title}</p> : <Link href={`/products/${i.handle}`} className="tlink font-[600]">{i.title}</Link>}<p className="small dim">{keySpecs(i).map(([k, v]) => `${k} ${v}`).join(', ')}</p></div>
                  <button type="button" className="grid size-11 place-items-center text-[var(--ink-2)]" aria-label={`Remove ${i.title} from my rig`} onClick={() => rigActions.remove(i.handle)}><Trash2 className="size-[18px]" strokeWidth={1.75} aria-hidden /></button>
                </li>
              ))}
            </ul>
            {facts.length > 0 && <section className="mt-9" aria-labelledby="works-h"><h2 id="works-h" className="h-sec">Does it all work together?</h2><dl className="mt-3" aria-live="polite">{facts.map((f) => <div key={f.label} className="grid gap-x-4 border-b border-[var(--line)] py-2.5 sm:grid-cols-[220px_1fr]"><dt><FitLabel fit={f.fit}>{f.label}: {f.value}</FitLabel></dt><dd className="small">{f.why}</dd></div>)}</dl></section>}
            {train?.target != null && <section className="mt-9" aria-labelledby="space-h"><h2 id="space-h" className="h-sec mb-3">Spacing to the sensor</h2><SpacingTrain spacing={train} /></section>}
            {missing.length > 0 && <section className="mt-9" aria-labelledby="miss-h"><h2 id="miss-h" className="h-sec">Still needed</h2><ul className="mt-2">{missing.map(({ for: f, pick: p }) => <li key={p.handle} className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] py-3"><span className="min-w-0"><Link href={`/products/${p.handle}`} className="link font-[600]">{p.title}</Link><span className="small dim block">For the {f.title}. {p.why}</span></span><button type="button" className="btn btn-line btn-sm" disabled={!p.canBuy} onClick={() => cartActions.add([{ merchandiseId: p.variantId, quantity: 1 }])}>Add {usd(p.price)}<span className="sr"> {p.title}</span></button></li>)}</ul></section>}
            {pairs.length > 0 && <details className="facet mt-9"><summary>Every pair we checked ({pairs.length})</summary><ul className="grid gap-2 pb-4">{pairs.map(({ a, b, v }) => <li key={a.handle + b.handle} className="small"><FitLabel fit={v.fit}>{a.title} and {b.title}</FitLabel><span className="block pl-5">{v.why}</span></li>)}</ul></details>}
            <div className="mt-7 flex flex-wrap gap-3"><Link href="/collections/all?rig=1" className="btn btn-act">Shop what works with it</Link><PlanTonight items={items} />{lines.length > 0 && <Link href={listHref(lines)} className="btn btn-line">Share or print this list</Link>}<Link href="/setup-check" className="btn btn-line">Ask us to check it</Link></div>
          </>
        )}
      </div>
      <aside aria-labelledby="add-h" className="self-start rounded-lg bg-[var(--wash)] p-5"><h2 id="add-h" className="h-sec mb-4">Add gear</h2><Finder /><details className="facet mt-4 !border-b-0"><summary>Not listed? Describe it<ChevronDown className="size-4" strokeWidth={1.75} aria-hidden /></summary><div className="pt-2"><OwnForm /></div></details></aside>
      <p className="sr">{items.length > 0 && `Your rig has ${[...new Set(items.map((i) => kindPlural(i.kind).toLowerCase()))].join(', ')}.`}</p>
    </div>
  )
}
