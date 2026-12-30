'use client'
import Link from 'next/link'
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { BuiltBy } from '@/components/BuiltBy'
import { ToolHeader } from '@/components/suite/ToolHeader'
import { CameraTab } from './CameraTab'
import { MaskTab } from './MaskTab'
import { MethodDrawer } from './MethodDrawer'
import { MirrorTab } from './MirrorTab'
import { NightTab } from './NightTab'
import { PhotoTab } from './PhotoTab'
import { TOUR } from './tour'

const CHECKS = [
  { id: 'photo', label: 'One photo', about: 'Stars, focus and corners', View: PhotoTab },
  { id: 'night', label: 'A whole night', about: 'Which photos to leave out', View: NightTab },
  { id: 'focus', label: 'Focus mask', about: 'Read the three spikes', View: MaskTab },
  { id: 'mirrors', label: 'Mirrors', about: 'Collimation from one star', View: MirrorTab },
  { id: 'camera', label: 'Camera test', about: 'Noise and gain', View: CameraTab },
] as const
type Id = (typeof CHECKS)[number]['id']

const onHash = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}
const fromHash = (): Id => CHECKS.find((c) => `#${c.id}` === window.location.hash)?.id ?? 'photo'

export function PhotoCheckApp() {
  // The address remembers the check, so a link can lead straight to one.
  const at = useSyncExternalStore<Id>(onHash, fromHash, () => 'photo')
  // Opened checks stay on the page, so a night that took minutes to measure is not lost by looking elsewhere.
  const [seen, setSeen] = useState<Id[]>(['photo'])
  if (!seen.includes(at)) setSeen([...seen, at])
  const tabs = useRef<HTMLDivElement>(null)
  const choose = (id: Id) => {
    window.history.replaceState(null, '', `#${id}`)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  }
  const onKey = (e: KeyboardEvent) => {
    const i = CHECKS.findIndex((c) => c.id === at), n = CHECKS.length
    const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    choose(CHECKS[to].id)
    tabs.current?.querySelectorAll<HTMLElement>('[role=tab]')[to].focus()
  }
  // A photo dropped beside the box would otherwise replace the page.
  useEffect(() => {
    const stop = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault() }
    window.addEventListener('dragover', stop)
    window.addEventListener('drop', stop)
    return () => {
      window.removeEventListener('dragover', stop)
      window.removeEventListener('drop', stop)
    }
  }, [])
  return (
    <div className="bf pc ph">
      <ToolHeader tour={TOUR} />
      <main className="bf-wrap">
        <div className="bf-title">
          <h1>Check My Photo <span>What your stars say</span></h1>
          <p>Open an astronomy photo and find out if focus, tracking and spacing were right, and what to change next time. Your photos stay on your device.</p>
        </div>
        <div ref={tabs} role="tablist" aria-label="What to check" className="ph-tabs" data-tour="checks" onKeyDown={onKey}>
          {CHECKS.map((c) => <button key={c.id} type="button" role="tab" id={`tab-${c.id}`} aria-selected={c.id === at} aria-controls={`panel-${c.id}`} tabIndex={c.id === at ? 0 : -1} onClick={() => choose(c.id)}><b>{c.label}</b><span>{c.about}</span></button>)}
        </div>
        {CHECKS.map(({ id, View }) => (
          <div key={id} role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} hidden={id !== at}>{seen.includes(id) && <View />}</div>
        ))}
        <div className="pc-drawers" data-tour="method"><MethodDrawer /></div>
      </main>
      <footer className="bf-footer bf-wrap">
        <span>Photos are measured on your device and never uploaded.</span>
        <div><Link href="/">MaxonOptics</Link><BuiltBy quiet /></div>
      </footer>
    </div>
  )
}
