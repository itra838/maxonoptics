'use client'
// The homepage opens on the store's main promise, working: pick three parts, see whether they fit.
import Link from 'next/link'
import { useId, useState } from 'react'
import { worst } from '@/lib/store/fit'
import { usd, type StoreItem } from '@/lib/store/item'
import { rigFacts } from '@/lib/store/setups'
import { FitLabel } from './bits'
import { rigActions } from './client'
import { Drawing } from './Drawing'

function Pick({ label, items, value, onChange }: { label: string; items: StoreItem[]; value: string; onChange: (h: string) => void }) {
  const id = useId()
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="label text-[var(--night-ink)]">{label}</label>
      <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        {items.map((i) => <option key={i.handle} value={i.handle}>{i.title}</option>)}
      </select>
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
    <div className="min-w-0">
      <div className="aspect-[400/176] w-full"><Drawing item={scope} camera={camera} detail wide plain /></div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Pick label="Telescope" items={scopes} value={scope.handle} onChange={(v) => set([v, m, c])} />
        <Pick label="Mount" items={mounts} value={mount.handle} onChange={(v) => set([s, v, c])} />
        <Pick label="Camera" items={cameras} value={camera.handle} onChange={(v) => set([s, m, v])} />
      </div>
      <div className="mt-4 border-t border-[var(--night-line)] pt-4">
        <p role="status" className="text-[17px]"><FitLabel fit={fit}><span className="text-[17px]">{SAY[fit]}</span></FitLabel></p>
        <ul className="mt-2 grid gap-x-8 gap-y-2 sm:grid-cols-2">
          {facts.map((f) => (
            <li key={f.label} className="small leading-snug text-[var(--night-ink)]"><FitLabel fit={f.fit}>{f.label}: {f.value}</FitLabel><span className="block pl-5">{f.why}</span></li>
          ))}
        </ul>
        <Link href="/rig" onClick={() => rigActions.add(scope.handle, mount.handle, camera.handle)} className="btn btn-night mt-4">Save these to My rig ({usd(scope.price + mount.price + camera.price)})</Link>
      </div>
    </div>
  )
}
