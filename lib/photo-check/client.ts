'use client'
// The page's side of the worker: one call, one answer.
import type { Calls, Reply, Request } from './worker'

let worker: Worker | null = null
let next = 1
const waiting = new Map<number, { done: (v: unknown) => void; fail: (e: Error) => void }>()

function start(): Worker {
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  w.onmessage = (e: MessageEvent<Reply>) => {
    const p = waiting.get(e.data.id)
    waiting.delete(e.data.id)
    if (e.data.error) p?.fail(new Error(e.data.error))
    else p?.done(e.data.out)
  }
  // The worker itself broke down, most often for lack of memory. A fresh one takes the next photo.
  w.onerror = () => {
    for (const p of waiting.values()) p.fail(new Error('The browser stopped working on this photo, most likely for lack of memory. Close other tabs, or save the photo at half size.'))
    waiting.clear()
    w.terminate()
    worker = null
  }
  return w
}

export function ask<K extends keyof Calls>(call: K, args: Calls[K]['args']): Promise<Calls[K]['out']> {
  worker ??= start()
  const id = next++
  return new Promise((done, fail) => {
    waiting.set(id, { done: done as (v: unknown) => void, fail })
    worker!.postMessage({ id, call, args } as Request)
  })
}
