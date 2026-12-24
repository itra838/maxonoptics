'use client'
import { useEffect, useState } from 'react'
import type { ForecastHistory } from '@/lib/astronomy/forecast-history'
import type { SkyConditionsPayload } from '@/lib/astronomy/weather'
import type { Place } from '@/lib/scorecard/engine'

export type Load<T> = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; data: T }
const LOADING = { state: 'loading' } as const
const seen = new Map<string, unknown>()

/** Fetches once per address. `retry` asks again after a failure. */
function useJson<T>(url: string | null): [Load<T>, () => void] {
  const [got, setGot] = useState<{ url: string; load: Load<T> } | null>(null)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    if (!url) return
    let live = true
    const done = (load: Load<T>) => live && setGot({ url, load })
    const known = seen.get(url)
    const job = known ? Promise.resolve(known as T) : fetch(url).then(async (r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const data = (await r.json()) as T
      seen.set(url, data)
      return data
    })
    job.then((data) => done({ state: 'ready', data }), () => done({ state: 'failed' }))
    return () => { live = false }
  }, [url, tries])
  return [got && got.url === url ? got.load : LOADING, () => { setGot(null); setTries((n) => n + 1) }]
}

export function useForecast(place: Place | null) {
  const q = place && `lat=${place.lat}&lon=${place.lon}`
  const [history, retryHistory] = useJson<ForecastHistory>(q && `/api/forecast-history?${q}`)
  const [conditions, retryConditions] = useJson<SkyConditionsPayload>(q && `/api/sky-conditions?${q}`)
  return { history, retryHistory, conditions, retryConditions }
}
