'use client'
// The two doors between My rig and Sky Explorer. Each needs a press: nothing is copied on its own.
import { useRouter } from 'next/navigation'
import { Telescope } from 'lucide-react'
import { useMemo } from 'react'
import { useProfile } from '@/lib/sky-planner/profile-store'
import type { StoreItem } from '@/lib/store/item'
import { hardwareFromItems, rigFromHardware } from '@/lib/suite/gear-link'
import { pendingGear } from '@/lib/suite/pending-gear'
import { rigActions, useCatalogue } from './client'

/** Opens Sky Explorer with this gear. Says nothing when the parts hold no telescope it can plan with. */
export function PlanTonight({ items, label = 'Plan tonight with this', className = 'btn btn-line' }: { items: StoreItem[]; label?: string; className?: string }) {
  const router = useRouter()
  const gear = useMemo(() => hardwareFromItems(items), [items])
  if (!gear) return null
  return <button type="button" className={className} onClick={() => { pendingGear.set(gear); router.push('/tools/sky-planner') }}><Telescope className="size-4" strokeWidth={1.75} aria-hidden />{label}</button>
}

/** Offers the gear saved in Sky Explorer to My rig, for as long as something in it is missing here. */
export function FromExplorer({ have }: { have: StoreItem[] }) {
  const gear = useProfile()?.hardware
  const usable = Boolean(gear && gear.mode !== 'naked-eye')
  const all = useCatalogue(usable)
  const found = useMemo(() => (gear && all ? rigFromHardware(gear, all, have) : null), [gear, all, have])
  if (!gear || !found || !(found.handles.length + found.own.length)) return null
  // Someone with a telescope in My rig already has told us what they use here.
  if (have.some((i) => i.kind === 'scope' || i.kind === 'smart')) return null
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg bg-[var(--wash)] p-4">
      <p className="min-w-0 flex-1 basis-64"><b className="font-[650]">You use {gear.label.replace(' · ', ' with ')} in Sky Explorer.</b> <span className="dim">Add it here and every product says whether it fits.{found.left && ` ${found.left}`}</span></p>
      <button type="button" className="btn btn-act" onClick={() => rigActions.merge(found.handles, found.own)}>Add it to My rig</button>
    </div>
  )
}
