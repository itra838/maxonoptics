'use client'
// Header of the instrument-style tools: suite mark, tutorial, and red light where the tool offers it.
import Link from 'next/link'
import { useRef, useState } from 'react'
import { setRed, useRed } from '@/lib/suite/red-light'
import { ToolTour, useTourSeen, type ToolTourConfig } from './ToolTour'

function RedLightSwitch() {
  const red = useRed()
  return (
    <button type="button" role="switch" aria-checked={red} className="bf-switch" onClick={() => setRed(!red)}>
      Red light<span className="track" aria-hidden><span /></span>
    </button>
  )
}

export function ToolHeader({ tour, redLight = false }: { tour: ToolTourConfig; redLight?: boolean }) {
  const seen = useTourSeen(tour.key)
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  return (
    <>
      <header className="bf-head bf-wrap">
        <Link href="/tools" className="bf-brand" aria-label="Maxon Astronomy Suite, all tools">
          <span className="bf-wordmark" aria-hidden />
          <span className="bf-brand-suite" aria-hidden>Astronomy Suite</span>
        </Link>
        <div className="bf-head-actions">
          <button ref={button} type="button" className="bf-switch" onClick={() => setOpen(true)}>Replay tutorial</button>
          {redLight && <RedLightSwitch />}
        </div>
      </header>
      {(open || seen === false) && (
        <ToolTour config={tour} onDone={() => {
          setOpen(false)
          button.current?.focus({ preventScroll: true })
        }} />
      )}
    </>
  )
}
