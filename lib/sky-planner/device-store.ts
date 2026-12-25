'use client'
// A small setting remembered on this device: read with a hook, checked on the way in, and kept in
// memory where the browser blocks storage.
import { useSyncExternalStore } from 'react'

export interface DeviceStore<T> {
  use: () => T
  get: () => T
  set: (value: T) => void
}

export function deviceStore<T>(key: string, parse: (raw: unknown) => T, fallback: T): DeviceStore<T> {
  const listeners = new Set<() => void>()
  let cacheRaw: string | null | undefined
  let cacheVal = fallback
  let memory: string | null = null
  const get = () => {
    let raw: string | null = null
    try {
      raw = window.localStorage.getItem(key)
    } catch {}
    raw ??= memory
    if (raw !== cacheRaw) {
      cacheRaw = raw
      try {
        cacheVal = raw ? parse(JSON.parse(raw)) : fallback
      } catch {
        cacheVal = fallback
      }
    }
    return cacheVal
  }
  const subscribe = (cb: () => void) => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key || e.key === null) cb()
    }
    listeners.add(cb)
    window.addEventListener('storage', onStorage)
    return () => {
      listeners.delete(cb)
      window.removeEventListener('storage', onStorage)
    }
  }
  return {
    get,
    use: () => useSyncExternalStore(subscribe, get, () => fallback),
    set: (value) => {
      memory = JSON.stringify(value)
      try {
        window.localStorage.setItem(key, memory)
      } catch {}
      for (const l of listeners) l()
    },
  }
}
