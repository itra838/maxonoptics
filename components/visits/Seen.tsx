'use client'
import { usePathname, useSearchParams } from 'next/navigation'
import { useEffect } from 'react'
import { track, type SeenProduct } from './track'

/** Every page counts once. Products, collections and searches say more about themselves, so they count through the parts below. */
export function SeenPage() {
  const path = usePathname()
  const q = useSearchParams().get('q')?.trim() ?? ''
  const search = path === '/search' ? q : ''
  useEffect(() => {
    if (search) track.search(search)
    else if (!/^\/(products|collections)\/./.test(path) || path === '/collections/all') track.page()
  }, [path, search])
  return null
}

export function SeenProductPage(p: SeenProduct) {
  // One view per product, whatever else on the page changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { track.product(p) }, [p.id])
  return null
}

export function SeenCollection({ id, handle }: { id: string; handle: string }) {
  useEffect(() => { track.collection({ id, handle }) }, [id, handle])
  return null
}
