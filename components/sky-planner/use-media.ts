'use client'
import { useSyncExternalStore } from 'react'

/** Live media-query match; `server` is the answer used while rendering on the server. */
export function useMedia(query: string, server = false): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
    () => server,
  )
}

/** Phone-width screens: charts redraw at a size where their labels stay readable. */
export const useIsPhone = () => useMedia('(max-width: 639px)')
