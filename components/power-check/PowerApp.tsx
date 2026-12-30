'use client'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { BuiltBy } from '@/components/BuiltBy'
import { hoursText, temp } from '@/lib/power-check/advice'
import { CHEMISTRIES, SOURCES } from '@/lib/power-check/chemistry'
import { DELIVERY_PCT, count, runBudget } from '@/lib/power-check/engine'
import { budgetOf, evaluate, withLabel, type Evaluation, type PowerState } from '@/lib/power-check/state'
import { updatePower, usePower } from '@/lib/power-check/store'
import { labelOf, loadStorePacks, type StorePack } from '@/lib/power-check/store-packs'
import { Drawer } from '@/components/backfocus/fields'
import { ToolHeader } from '@/components/suite/ToolHeader'
import { ChargeSection } from './ChargeSection'
import { EnergyLadder } from './EnergyLadder'
import { LabelSection } from './LabelSection'
import { NightSection } from './NightSection'
import { PowerSuggestions } from './PowerSuggestions'
import { TOUR } from './tour'

function PackDrawer({ state, evaluation: e }: { state: PowerState; evaluation: Evaluation }) {
  const [packs, setPacks] = useState<StorePack[] | 'idle' | 'loading' | 'failed'>('idle')
  const load = () => {
    if (packs !== 'idle' && packs !== 'failed') return
    setPacks('loading')
    loadStorePacks().then(setPacks, () => setPacks('failed'))
  }
  return (
    <Drawer title="Packs in the store" hint="Checked against this night" onOpen={load}>
      {(packs === 'loading' || packs === 'idle') && <p>Reading the catalog.</p>}
      {packs === 'failed' && <p>The catalog did not load. <button type="button" className="bf-link" onClick={load}>Try again</button></p>}
      {Array.isArray(packs) && packs.length === 0 && <p>No listed product publishes a 12 V output and a capacity yet.</p>}
      {Array.isArray(packs) && packs.length > 0 && (
        <ul className="bf-found pc-packs">
          {packs.map((p) => {
            const next = withLabel(state, labelOf(p))
            const o = runBudget(p.wh, e.watts, budgetOf(next))
            return (
              <li key={p.handle}>
                <Link href={`/products/${p.handle}`} className="bf-found-name">{p.title}</Link>
                <span className="bf-n">{count(p.wh)} Wh</span>
                <span>{CHEMISTRIES[p.chemistry].name}{!p.chemistryListed && ', assumed'}</span>
                <span data-fit={o.covers === false ? 'mismatch' : undefined}>{o.hours === null ? 'No runtime' : `${hoursText(o.hours)} h${o.covers ? ', covers it' : ', too short'}`}</span>
                <button type="button" className="bf-btn" aria-label={`Use ${p.title}`} onClick={() => updatePower((s) => withLabel(s, labelOf(p)))}>Use</button>
              </li>
            )
          })}
        </ul>
      )}
    </Drawer>
  )
}

function SourcesDrawer() {
  return (
    <Drawer title="Sources and assumptions" hint="Every figure, and what is left out">
      <div className="pc-method">
        <div>
          <h3>Equations</h3>
          <dl className="bf-math-dl">
            <dt>Energy</dt><dd className="bf-eq">Wh = mAh ÷ 1000 × V</dd>
            <dt>Same energy at 12 V</dt><dd className="bf-eq">Ah = Wh ÷ 12</dd>
            <dt>Usable</dt><dd className="bf-eq">Wh × age × cold × (1 − reserve) × delivery</dd>
            <dt>Runtime</dt><dd className="bf-eq">h = usable Wh ÷ average W</dd>
          </dl>
          <table className="bf-table">
            <caption>Capacity left in the cold, percent of rated</caption>
            <thead><tr><th scope="col">Battery at</th>{[-20, -10, 0, 25].map((t) => <th key={t} scope="col">{temp(t)}</th>)}</tr></thead>
            <tbody>
              <tr><th scope="row">LiFePO4</th><td>50</td><td>60</td><td>80</td><td>100</td></tr>
              <tr><th scope="row">Lithium-ion</th><td>70</td><td>75</td><td>80</td><td>100</td></tr>
              <tr><th scope="row">AGM, 20-hour load</th><td>55</td><td>77</td><td>87</td><td>100</td></tr>
              <tr><th scope="row">AGM, 4-hour load</th><td>40</td><td>55</td><td>64</td><td>76</td></tr>
            </tbody>
          </table>
          <p className="bf-help">Between these points the tool draws a straight line. Below {temp(-20)} it gives no figure.</p>
        </div>
        <div>
          <h3>This tool’s own assumptions</h3>
          <ul>
            <li>A 12 V battery loses {100 - DELIVERY_PCT.direct}% in cables and plugs. This is an allowance, not a measurement.</li>
            <li>A pack that converts keeps {DELIVERY_PCT.converted}%, taken from Anker’s range for 5 V power banks. Good 12 V converters can do better.</li>
            <li>The 20% reserve for lithium is a safety margin, not a maker’s rule.</li>
          </ul>
          <h3>Not counted</h3>
          <ul>
            <li>What a power station uses to keep itself running, often a few watts.</li>
            <li>Voltage sag. A cold or nearly empty battery can dip under load, and the EQ6-R manual says its motors stop when the voltage is too low.</li>
            <li>Warmth from use, or from an insulated box. Both help, so real results can be better.</li>
          </ul>
          <p>Thin cables and mains inverters waste power too. See <Link href="/articles/voltage-drop">what a long cable costs you</Link> and <Link href="/articles/camera-cooling">when a cooled camera is worth the power</Link>.</p>
          <p>These are planning figures. Your battery’s manual comes first, above all for charging.</p>
        </div>
        <div className="pc-sources">
          <h3>Sources</h3>
          <ul>{SOURCES.map((x) => <li key={x.id}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a><span>{x.used}</span></li>)}</ul>
        </div>
      </div>
    </Drawer>
  )
}

export function PowerApp() {
  const state = usePower()
  const evaluation = useMemo(() => evaluate(state), [state])
  return (
    <div className="bf pc">
      <ToolHeader tour={TOUR} />
      <main className="bf-wrap">
        <div className="bf-title">
          <h1>12V Power <span>&amp; Cold-Derating Sanity Check</span></h1>
          <p>Battery labels count at 3.2 or 3.7 V. Your gear runs at 12 V, in the cold. See what is really in the box, how long it lasts, and when it is safe to charge.</p>
        </div>
        <LabelSection state={state} evaluation={evaluation} />
        <EnergyLadder state={state} evaluation={evaluation} />
        <NightSection state={state} evaluation={evaluation} />
        <PowerSuggestions state={state} evaluation={evaluation} />
        <ChargeSection state={state} evaluation={evaluation} />
        <div className="pc-drawers">
          <PackDrawer state={state} evaluation={evaluation} />
          <div data-tour="sources"><SourcesDrawer /></div>
        </div>
      </main>
      <footer className="bf-footer bf-wrap">
        <span>Your settings are saved only in this page’s address.</span>
        <div><Link href="/">MaxonOptics</Link><BuiltBy quiet /></div>
      </footer>
    </div>
  )
}
