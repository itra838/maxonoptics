'use client'
import { temp, toC, toF } from '@/lib/power-check/advice'
import { CHARGE_ZONES, CHEMISTRIES, chargeVerdict } from '@/lib/power-check/chemistry'
import { LIMITS, type Evaluation, type PowerState } from '@/lib/power-check/state'
import { patchPower } from '@/lib/power-check/store'
import { NumField } from '@/components/backfocus/fields'
import { Slider } from './NightSection'

const MIN = LIMITS.tempMin
const MAX = LIMITS.chargeMax
const at = (c: number) => ((Math.min(MAX, Math.max(MIN, c)) - MIN) / (MAX - MIN)) * 100
const MARKS = { stop: 'No', wait: 'Wait', slow: 'Gently', ok: 'Fine', manual: '' }

export function ChargeSection({ state: s, evaluation: e }: { state: PowerState; evaluation: Evaluation }) {
  const chem = CHEMISTRIES[s.chemistry]
  const lithium = s.chemistry !== 'lead'
  const c = s.chargeC ?? s.tempC
  const v = chargeVerdict(s.chemistry, c, s.manualMinC)
  const watts = v.maxRateC !== null && e.label.wh !== null ? Math.floor(e.label.wh * v.maxRateC) : null
  const zones = CHARGE_ZONES[s.chemistry].map((z, i, all) => {
    const from = i === 0 ? MIN : all[i - 1].below
    return { ...z, from: at(from), width: at(z.below) - at(from) }
  })
  return (
    <section className="pc-section" aria-labelledby="charge-h">
      <div className="bf-work pc-work pc-charge-work">
        <div data-tour="charge">
          <div className="bf-section-head"><h2 id="charge-h">Is it safe to charge?</h2></div>
          <div className="pc-charge">
            <Slider label="Battery temperature when you charge" value={c} min={MIN} max={MAX} text={temp(c)} onChange={(chargeC) => patchPower({ chargeC })} />
            <div className="pc-zones" aria-hidden>
              {zones.map((z) => <span key={z.from} data-level={z.level} style={{ left: `${z.from}%`, width: `${z.width}%` }}>{z.width > 5 && MARKS[z.level]}</span>)}
              {s.manualMinC !== null && <i style={{ left: `${at(s.manualMinC)}%` }} />}
            </div>
            <div className="pc-ticks" aria-hidden>{[-20, 0, 20, 40].map((t) => <span key={t} style={{ left: `${at(t)}%` }}>{String(toF(t)).replace('-', '−')} °F</span>)}</div>
          </div>
          <div className="pc-manual" data-tour="manual">
            <NumField showLabel="Lowest charging temperature in your manual" label="Manual minimum" unit="°F" min={toF(LIMITS.tempMin)} max={toF(LIMITS.tempMax)} placeholder="not entered" value={s.manualMinC === null ? null : toF(s.manualMinC)} onChange={(x) => patchPower({ manualMinC: x === undefined ? null : toC(x) })} />
            <p className="bf-help">{s.manualMinC === null ? 'The maker’s own limit comes first. Enter it and the tool follows it.' : `That is ${temp(s.manualMinC)}. The tool follows it.`}</p>
          </div>
        </div>
        <div className="bf-readout" data-tour="verdict">
          <h3 className="pc-over">At {temp(c)}</h3>
          <p className="bf-delta pc-verdict" data-level={v.level} role="status">{v.title}</p>
          <p className="bf-headline">{v.text}</p>
          {v.maxRateC !== null && (
            <div className="bf-block">
              <h3>Gentle limit</h3>
              <p className="pc-buy">{watts === null ? `${v.maxRateC}C` : `${watts} W at most`}</p>
              <p>{v.maxRateC}C, {watts === null ? 'as a share of the battery’s capacity' : `which is ${Math.round(v.maxRateC * 100)}% of its energy per hour`}. If your manual gives a lower limit, use that.</p>
            </div>
          )}
        </div>
        <div className="pc-truths bf-prose">
          <h3>{lithium ? 'What the cold warning means' : 'What the cold does to lead-acid'}</h3>
          {lithium ? (
            <ul>
              <li><b>It is about charging, not using.</b> Makers let {chem.short} run gear down to {temp(-20)}. Charging is the part that stops at freezing.</li>
              <li><b>Lost runtime comes back. Plating does not.</b> A cold battery recovers its capacity as it warms. Lithium plated by cold charging is permanent damage.</li>
              <li><b>Do not count on the pack to refuse.</b> Many have a cutoff for this and some do not. Unless the manual says so, assume yours has none.</li>
              <li><b>Air is not battery.</b> A pack left out all night can stay below freezing for hours after sunrise, or in a car. Let it warm through indoors, then charge.</li>
            </ul>
          ) : (
            <ul>
              <li><b>An empty one can freeze.</b> A full battery is safe far below zero. At a quarter charge it freezes near {temp(-13)}.</li>
              <li><b>Recharge soon after use.</b> Charging it the next morning protects it from both freezing and wear.</li>
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}
