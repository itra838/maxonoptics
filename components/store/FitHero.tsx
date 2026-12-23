'use client'
// The store's main promise, working on the homepage: pick three parts, see whether they fit.
import Link from 'next/link'
import { useId, useState } from 'react'
import { worst } from '@/lib/store/fit'
import { usd, type StoreItem } from '@/lib/store/item'
import { rigFacts } from '@/lib/store/setups'
import { FitLabel } from './bits'
import { rigActions } from './client'
import { Drawing } from './Drawing'

function Part({ label, items, item, onChange }: { label: string; items: StoreItem[]; item: StoreItem; onChange: (h: string) => void }) {
  const id = useId()
  return (
    <div className="trio-part">
      <div className="plate"><Drawing item={item} /></div>
      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-2"><label htmlFor={id} className="font-[650]">{label}</label><span className="font-[650]">{usd(item.price)}</span></div>
        <select id={id} className="field mt-2" value={item.handle} onChange={(e) => onChange(e.target.value)}>
          {items.map((i) => <option key={i.handle} value={i.handle}>{i.title}</option>)}
        </select>
      </div>
    </div>
  )
}

const SAY = { fits: 'These three work together', needs: 'Works with an extra part', unknown: 'Works on paper, with one figure to confirm', no: 'These parts don\'t work together' }

export function FitHero({ scopes, mounts, cameras, start }: { scopes: StoreItem[]; mounts: StoreItem[]; cameras: StoreItem[]; start: [string, string, string] }) {
  const [[s, m, c], set] = useState(start)
  const scope = scopes.find((i) => i.handle === s) ?? scopes[0]
  const mount = mounts.find((i) => i.handle === m) ?? mounts[0]
  const camera = cameras.find((i) => i.handle === c) ?? cameras[0]
  const facts = rigFacts([scope, mount, camera])
  // Power is one cheap part and never the reason a rig fails, so it's listed but doesn't lead.
  const fit = worst(facts.filter((f) => f.label !== 'Power').map((f) => ({ verdict: { fit: f.fit, why: f.why } }))) ?? 'unknown'
  return (
    <div className="trio">
      <Part label="Telescope" items={scopes} item={scope} onChange={(v) => set([v, m, c])} />
      <Part label="Mount" items={mounts} item={mount} onChange={(v) => set([s, v, c])} />
      <Part label="Camera" items={cameras} item={camera} onChange={(v) => set([s, m, v])} />
      <div className="trio-verdict">
        <p role="status" className={`tint-${fit} rounded-md px-3 py-2.5`}><FitLabel fit={fit}><span className="text-[16.5px]">{SAY[fit]}</span></FitLabel></p>
        <ul className="mt-3 grid gap-2.5">
          {facts.map((f) => (
            <li key={f.label} className="small leading-snug"><FitLabel fit={f.fit}>{f.label}: {f.value}</FitLabel><span className="dim block pl-5">{f.why}</span></li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
          <p><span className="price">{usd(scope.price + mount.price + camera.price)}</span><span className="small dim block">for all three</span></p>
          <Link href="/rig" onClick={() => rigActions.add(scope.handle, mount.handle, camera.handle)} className="btn btn-act">Save to My rig</Link>
        </div>
      </div>
    </div>
  )
}
