'use client'
import { useId, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { advise, headline, hoursText, one, requiredLabel, rigName, temp } from '@/lib/power-check/advice'
import { CHEMISTRIES } from '@/lib/power-check/chemistry'
import { DELIVERY_PCT, count, loadWatts, type Delivery } from '@/lib/power-check/engine'
import { CUSTOM_GEAR, GEAR, findGear, toLoad, type RigItem } from '@/lib/power-check/gear'
import { HEALTH, LIMITS, MAX_RIG, newUid, type Evaluation, type PowerState } from '@/lib/power-check/state'
import { patchPower, updatePower } from '@/lib/power-check/store'
import { NumField, Select } from '@/components/backfocus/fields'

export function Slider({ label, value, min, max, step = 1, text, onChange, help }: {
  label: string; value: number; min: number; max: number; step?: number; text: string; onChange: (v: number) => void; help?: string
}) {
  const id = useId()
  return (
    <div className="pc-slider">
      <label htmlFor={id} className="bf-field-label">{label}</label>
      <output htmlFor={id}>{text}</output>
      <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} aria-describedby={help ? `${id}-h` : undefined}
        style={{ '--at': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
      {help && <p id={`${id}-h`} className="bf-help">{help}</p>}
    </div>
  )
}

const patchItem = (uid: string, patch: Partial<RigItem>) => updatePower((s) => ({ ...s, rig: s.rig.map((r) => (r.uid === uid ? { ...r, ...patch } : r)) }))

function GearRow({ r }: { r: RigItem }) {
  const g = findGear(r.item)
  const name = rigName(r.item)
  const load = toLoad(r)
  const dialed = g?.dial && r.watts === undefined
  return (
    <li className="pc-gear">
      <div className="pc-gear-main">
        <span className="pc-gear-name">{name}{g?.evidence === 'estimate' && r.watts === undefined && <> <span className="bf-unverified">[ESTIMATE]</span></>}</span>
        <NumField label={`Average watts of ${name}`} unit="W" max={LIMITS.watts} placeholder="0" value={Number(loadWatts(load).toFixed(1))} onChange={(v) => patchItem(r.uid, { watts: v })} />
        <button type="button" className="bf-icon" aria-label={`Remove ${name}`} title="Remove" onClick={() => updatePower((s) => ({ ...s, rig: s.rig.filter((x) => x.uid !== r.uid) }))}>
          <X size={15} strokeWidth={1.5} />
        </button>
      </div>
      {dialed && <Slider label={g.dial!} value={r.dutyPct} min={0} max={100} step={5} text={`${r.dutyPct}%`} onChange={(dutyPct) => patchItem(r.uid, { dutyPct })} help={g.dialHelp} />}
      <p className="pc-source">
        {g && r.watts !== undefined ? <>Your own figure. <button type="button" className="bf-link" onClick={() => patchItem(r.uid, { watts: undefined })}>Use the listed one</button></>
          : g ? (g.url ? <a href={g.url} target="_blank" rel="noopener noreferrer">{g.source}</a> : g.source)
            : 'Volts × amps from its label is the most it takes. A plug-in meter gives the average.'}
      </p>
    </li>
  )
}

function AddGear({ full }: { full: boolean }) {
  const [choice, setChoice] = useState('dew-guide')
  return (
    <div className="bf-add">
      <Select showLabel label="Add a device" value={choice} onChange={setChoice}>
        {GEAR.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        <option value={CUSTOM_GEAR}>Other device</option>
      </Select>
      <button type="button" className="bf-btn" disabled={full} onClick={() => updatePower((s) => ({ ...s, rig: [...s.rig, { uid: newUid(), item: choice, dutyPct: 100, ...(choice === CUSTOM_GEAR ? { watts: 10 } : {}) }] }))}>
        <Plus size={14} strokeWidth={1.5} aria-hidden /> Add
      </button>
      {full && <p className="bf-help">The list holds up to {MAX_RIG} devices.</p>}
    </div>
  )
}

export function NightSection({ state: s, evaluation: e }: { state: PowerState; evaluation: Evaluation }) {
  const chem = CHEMISTRIES[s.chemistry]
  const o = e.outcome
  const hours = o?.hours ?? null
  const advice = advise(s, e)
  const cold = o?.capacityPct ?? null
  return (
    <section className="pc-section" aria-labelledby="night-h">
      <div className="bf-work pc-work">
        <p className="bf-now" aria-hidden>
          <span>Runs <b>{hours === null ? 'unknown' : `${hoursText(hours)} h`}</b></span>
          <span>{s.hours} h needed</span>
        </p>
        <div>
          <div className="bf-section-head"><h2 id="night-h">What it runs tonight</h2></div>
          <div className="pc-sliders" data-tour="night">
            <Slider
              label="Battery temperature" value={s.tempC} min={LIMITS.tempMin} max={LIMITS.tempMax} text={temp(s.tempC)} onChange={(tempC) => patchPower({ tempC })}
              help={cold === null ? 'Below the range makers rate.' : `The battery itself, not the air. At this temperature it gives about ${Math.round(cold)}% of its rating.`}
            />
            <Slider label="Hours you need" value={s.hours} min={1} max={Math.max(16, s.hours)} step={0.5} text={`${s.hours} h`} onChange={(h) => patchPower({ hours: h })} help="From setup to packing up, not only the hours you expose." />
          </div>
          <div data-tour="gear">
            <h3 className="pc-gear-h">Your gear</h3>
            <ul>{s.rig.map((r) => <GearRow key={r.uid} r={r} />)}</ul>
            {s.rig.length === 0 && <p className="bf-help">Nothing here yet. Add what runs from this battery.</p>}
            <div className="bf-foot"><AddGear full={s.rig.length >= MAX_RIG} /></div>
          </div>
          <div className="pc-assume" data-tour="assumptions">
            <h3>Assumptions you can change</h3>
            <div className="pc-assume-grid">
              <NumField showLabel="Kept in reserve" label="Reserve" unit="%" max={90} value={e.budget.reservePct} onChange={(v) => patchPower({ reservePct: v ?? null })} />
              <Select showLabel label="Battery age" value={String(s.healthPct)} onChange={(v) => patchPower({ healthPct: Number(v) })}>
                {HEALTH.map((h) => <option key={h} value={h}>{h === 100 ? 'New, 100%' : h === 90 ? 'A few years, 90%' : 'Worn, 80%'}</option>)}
              </Select>
              <Select showLabel label="How it makes 12 V" value={e.budget.delivery} onChange={(v) => patchPower({ delivery: v as Delivery })}>
                <option value="converted">Converts, keeps {DELIVERY_PCT.converted}%</option>
                <option value="direct">Is a 12 V battery, keeps {DELIVERY_PCT.direct}%</option>
              </Select>
              <NumField showLabel="12 V output limit" label="Output limit" unit="A" min={0.1} max={LIMITS.outputA} placeholder="unknown" value={s.outputA} onChange={(v) => patchPower({ outputA: v ?? null })} />
            </div>
            <p className="bf-help">{chem.reserveWhy}</p>
          </div>
        </div>

        <div className="bf-readout" data-tour="runtime">
          <h3 className="pc-over">Runs for</h3>
          <p className="bf-delta" data-unknown={hours === null || undefined}>{hours === null ? 'Unknown' : <>{hoursText(hours)}<span> h</span></>}</p>
          <p className="bf-headline" role="status" data-short={o?.covers === false || undefined}>{headline(s, e)}</p>
          {hours !== null && (
            <div className="pc-gauge" aria-hidden>
              <span style={{ width: `${Math.min(100, (hours / s.hours) * 100)}%` }} />
            </div>
          )}
          <dl className="bf-sum">
            <div><dt>Average draw</dt><dd>{one(e.watts)} W, {one(e.watts / 12)} A</dd></div>
            {o?.usableWh != null && <div><dt>Energy that reaches the gear</dt><dd>{count(o.usableWh)} Wh</dd></div>}
            {o && e.watts > 0 && <div data-total><dt>Energy the night needs</dt><dd>{count(o.needWh)} Wh</dd></div>}
          </dl>
          {e.required !== null && (
            <div className="bf-block">
              <h3>Label to look for</h3>
              <p className="pc-buy">{requiredLabel(s, e.required)}</p>
              <p>The smallest {chem.short} battery that covers this night, with the cold, the reserve and the losses counted.</p>
            </div>
          )}
          {advice.length > 0 && (
            <div className="bf-block">
              <h3>Checks</h3>
              <ul className="bf-findings">{advice.map((a) => <li key={a.code} data-severity={a.severity}>{a.text}</li>)}</ul>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
