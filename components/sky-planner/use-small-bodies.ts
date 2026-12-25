'use client'
import { useEffect, useState } from 'react'
import type { SmallBodiesPayload } from '@/lib/astronomy/small-bodies'

let bodies: SmallBodiesPayload | null = null
let asked: Promise<SmallBodiesPayload> | null = null
/** One request per visit however many parts ask; a failure can be tried again. */
function ask(): Promise<SmallBodiesPayload> {
  asked ??= fetch('/api/small-bodies')
    .then((r) => (r.ok ? (r.json() as Promise<SmallBodiesPayload>) : Promise.reject(new Error(String(r.status)))))
    .then((d) => (bodies = d))
    .catch((e: unknown) => {
      asked = null
      throw e
    })
  return asked
}

/** Orbits of comets and bright asteroids: undefined while loading, null when it failed. */
export function useSmallBodies(on = true): SmallBodiesPayload | null | undefined {
  const [data, setData] = useState<SmallBodiesPayload | null | undefined>(bodies ?? undefined)
  useEffect(() => {
    if (!on || data) return
    let stale = false
    ask().then(
      (d) => {
        if (!stale) setData(d)
      },
      () => {
        if (!stale) setData(null)
      },
    )
    return () => {
      stale = true
    }
  }, [on, data])
  return data
}
