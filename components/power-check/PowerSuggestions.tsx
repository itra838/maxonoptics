'use client'
import { useEffect, useMemo, useState } from 'react'
import { loadCatalogue } from '@/components/store/client'
import { Suggestions } from '@/components/suite/Suggestions'
import type { Evaluation, PowerState } from '@/lib/power-check/state'
import { loadStorePacks, type StorePack } from '@/lib/power-check/store-packs'
import type { StoreItem } from '@/lib/store/item'
import { powerHasGap, suggestPower } from '@/lib/suggest/power'

/** Nothing loads, and nothing shows, while the battery covers the night. */
export function PowerSuggestions({ state, evaluation }: { state: PowerState; evaluation: Evaluation }) {
  const [store, setStore] = useState<{ items: StoreItem[]; packs: StorePack[] } | null>(null)
  const gap = powerHasGap(state, evaluation)
  const wanted = gap && store === null
  useEffect(() => {
    if (!wanted) return
    let live = true
    // The tool works without the store, so a failed load just leaves the section out.
    Promise.all([loadCatalogue(), loadStorePacks()]).then(([items, packs]) => live && setStore({ items, packs }), () => {})
    return () => { live = false }
  }, [wanted])
  const list = useMemo(() => (store ? suggestPower(state, evaluation, store.items, store.packs) : []), [state, evaluation, store])
  return <Suggestions list={list} />
}
