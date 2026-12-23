'use client'
// Red light for the dark-field tools. One setting, shared by every tool that offers it.
import { useSyncExternalStore } from 'react'

const KEY = 'maxon.backfocus.red.v1'
let red: boolean | null = null
const listeners = new Set<() => void>()
function read(): boolean {
  if (red === null) {
    try {
      red = window.localStorage.getItem(KEY) === '1'
    } catch {
      red = false
    }
  }
  return red
}
export function setRed(on: boolean) {
  red = on
  try {
    window.localStorage.setItem(KEY, on ? '1' : '0')
  } catch {
    // Private browsing: the mode still works for this visit.
  }
  listeners.forEach((l) => l())
}
const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}
export const useRed = () => useSyncExternalStore(subscribe, read, () => false)
