'use client'
import { CHEMISTRIES, CHEMISTRY_IDS, type ChemistryId } from '@/lib/power-check/chemistry'
import { at12, one } from '@/lib/power-check/advice'
import { count, type CapacityUnit } from '@/lib/power-check/engine'
import { LIMITS, STARTERS, UNITS, VOLTS, matchStarter, withLabel, type Evaluation, type PowerState, type StarterId } from '@/lib/power-check/state'
import { updatePower, patchPower } from '@/lib/power-check/store'
import { Choice, NumField, Select } from '@/components/backfocus/fields'

const FLIGHT = {
  cabin: 'Up to 100 Wh: cabin bag',
  approval: '101 to 160 Wh: ask the airline',
  forbidden: 'Over 160 Wh: not allowed',
  'not-lithium': 'Lead-acid: ask the airline',
}

/** Carry the label over in the form the new chemistry is sold in, so switching never leaves a nonsense voltage. */
function changeChemistry(s: PowerState, chemistry: ChemistryId): PowerState {
  const old = CHEMISTRIES[s.chemistry]
  const now = CHEMISTRIES[chemistry]
  const next = withLabel(s, { chemistry, capacity: s.capacity, unit: s.unit, volts: s.volts, printedWh: s.printedWh })
  if (chemistry === 'lead') {
    const cell = s.unit === 'mAh'
    return { ...next, volts: 12, unit: cell ? 'Ah' : s.unit, capacity: cell && s.capacity !== null ? s.capacity / 1000 : s.capacity }
  }
  if (s.volts !== null && old.labelVolts.includes(s.volts)) return { ...next, volts: now.labelVolts[now.labelVolts.length - 1] }
  return next
}

export function LabelSection({ state: s, evaluation: { label } }: { state: PowerState; evaluation: Evaluation }) {
  const starter = matchStarter(s)
  const printed = s.capacity === null ? '' : s.unit === 'mAh' ? `${count(s.capacity)} mAh` : `${s.capacity} ${s.unit}`
  const known = label.wh !== null && label.ahAt12 !== null
  return (
    <section aria-labelledby="label-h">
      <div className="bf-work pc-work">
        <div data-tour="label">
          <div className="bf-section-head">
            <h2 id="label-h">What the label really holds</h2>
            <Select showLabel label="Start from an example" className="bf-starter" value={starter ?? ''} onChange={(v) => {
              const x = STARTERS.find((o) => o.id === (v as StarterId))
              if (x) updatePower((now) => withLabel(now, x.part))
            }}>
              {starter === null && <option value="">Your own battery</option>}
              {STARTERS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </Select>
          </div>
          <div className="pc-fields">
            <Choice<ChemistryId>
              legend="Chemistry" value={s.chemistry} onChange={(c) => updatePower((now) => changeChemistry(now, c))}
              options={CHEMISTRY_IDS.map((id) => ({ value: id, label: CHEMISTRIES[id].name }))}
            />
            <div className="pc-label-row">
              <NumField showLabel="Capacity on the label" label="Capacity" unit="" min={0} max={LIMITS.capacity} placeholder="none" value={s.capacity} onChange={(v) => patchPower({ capacity: v ?? null })} />
              <Select showLabel label="Unit" value={s.unit} onChange={(v) => patchPower({ unit: v as CapacityUnit })}>
                {UNITS.map((u) => <option key={u}>{u}</option>)}
              </Select>
              {s.unit !== 'Wh' && (
                <>
                  <Select showLabel label="Printed at" value={s.volts === null ? '' : String(s.volts)} onChange={(v) => patchPower({ volts: v === '' ? null : Number(v) })}>
                    {VOLTS.map((v) => <option key={v} value={v}>{v} V</option>)}
                    <option value="">Not printed</option>
                  </Select>
                  <NumField showLabel="Wh, if printed" label="Watt-hours" unit="Wh" min={0} max={LIMITS.printedWh} placeholder="none" value={s.printedWh} onChange={(v) => patchPower({ printedWh: v ?? null })} />
                </>
              )}
            </div>
            <p className="bf-help">The small print counts most. Find the voltage beside the mAh, or a figure in Wh, on the case or in the manual.</p>
            {label.findings.map((f) => <p key={f.code} className="pc-finding" data-severity={f.severity}>{f.text}</p>)}
          </div>
        </div>

        <div className="bf-readout pc-readout" data-tour="truth">
          <h3 className="pc-over">At 12 V</h3>
          <p className="bf-delta" data-unknown={!known || undefined}>{known ? <>{at12(label.wh!)}<span> Ah</span></> : 'Unknown'}</p>
          <p className="bf-headline" role="status">
            {!known ? 'Enter the capacity printed on the battery.'
              : label.overstated !== null ? <>Not {Number(label.ampHours!.toFixed(1))} Ah. The {printed} is counted at {label.volts} V, one cell’s voltage. Read as 12 V, it looks {one(label.overstated)} times bigger than it is.</>
                : s.unit === 'Wh' ? 'Watt-hours already include the voltage. This is the one figure you can compare between any two packs.'
                  : 'This label counts at battery voltage, so the amp-hours mean what they say.'}
          </p>
          {known && (
            <dl className="bf-sum">
              <div data-total><dt>Energy, amp-hours × volts</dt><dd>{count(label.wh!)} Wh</dd></div>
              {label.mythWh !== null && <div><dt>If it were {Number(label.ampHours!.toFixed(1))} Ah at 12 V</dt><dd className="pc-struck">{count(label.mythWh)} Wh</dd></div>}
              {label.flight && <div><dt>Flying in the US</dt><dd className="pc-words">{FLIGHT[label.flight]}</dd></div>}
            </dl>
          )}
        </div>
      </div>
    </section>
  )
}
