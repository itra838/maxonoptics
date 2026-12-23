// Where the energy goes: every bar on one scale, from what the label suggests down to what reaches the gear.
import { temp } from '@/lib/power-check/advice'
import { CHEMISTRIES } from '@/lib/power-check/chemistry'
import { DELIVERY_PCT, count, type Stage } from '@/lib/power-check/engine'
import type { Evaluation, PowerState } from '@/lib/power-check/state'

export function EnergyLadder({ state: s, evaluation: e }: { state: PowerState; evaluation: Evaluation }) {
  const o = e.outcome
  if (!o) return null
  const need = o.needWh
  const max = Math.max(e.label.mythWh ?? 0, o.stages[0].wh, need) * 1.02
  const text: Record<Stage['id'], [string, string]> = {
    label: ['Real energy', 'amp-hours × volts'],
    age: ['After aging', `${e.budget.healthPct}% of new`],
    cold: ['After the cold', `${Math.round(o.capacityPct ?? 0)}% left at ${temp(s.tempC)}`],
    reserve: ['After the reserve', `${e.budget.reservePct}% stays in the battery`],
    delivery: ['Reaches your gear', e.budget.delivery === 'direct' ? `${100 - DELIVERY_PCT.direct}% lost in cables` : `${100 - DELIVERY_PCT.converted}% lost making 12 V`],
  }
  const pct = (wh: number) => `${((wh / max) * 100).toFixed(3)}%`
  return (
    <figure className="pc-ladder" data-tour="ladder" aria-labelledby="ladder-h">
      <h2 id="ladder-h">Where the energy goes</h2>
      <ol>
        {e.label.mythWh !== null && (
          <li data-myth>
            <span className="pc-step"><b>The myth</b><span>mAh read as if it were 12 V</span></span>
            <span className="pc-track"><span className="pc-bar" style={{ width: pct(e.label.mythWh) }} /></span>
            <span className="pc-wh">{count(e.label.mythWh)} Wh</span>
          </li>
        )}
        {o.stages.map((x) => (
          <li key={x.id} data-last={x.id === 'delivery' || undefined}>
            <span className="pc-step"><b>{text[x.id][0]}</b><span>{text[x.id][1]}</span></span>
            <span className="pc-track">
              {x.lostWh > 0 && <span className="pc-lost" style={{ width: pct(x.wh + x.lostWh) }} />}
              <span className="pc-bar" style={{ width: pct(x.wh) }} />
            </span>
            <span className="pc-wh">{count(x.wh)} Wh</span>
          </li>
        ))}
        {need > 0 && (
          <li data-need>
            <span className="pc-step"><b>Your night needs</b><span>{e.watts.toFixed(0)} W for {s.hours} h</span></span>
            <span className="pc-track"><span className="pc-bar" style={{ width: pct(need) }} /></span>
            <span className="pc-wh">{count(need)} Wh</span>
          </li>
        )}
      </ol>
      <figcaption>
        {o.capacityPct === null
          ? `Below ${temp(CHEMISTRIES[s.chemistry].minDischargeC)} there is no published figure for this chemistry, so the count stops at the label.`
          : `All bars share one scale. The faint part of each bar is what that step takes away. ${CHEMISTRIES[s.chemistry].curveNote}`}
      </figcaption>
    </figure>
  )
}
