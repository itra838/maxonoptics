'use client'
import Link from 'next/link'
import { useState } from 'react'
import { chooseCounting, useConsent } from './track'

/** Asked only where the law wants a yes first, such as the EU. Everyone else never sees it. */
export function VisitNotice() {
  const consent = useConsent()
  const [done, setDone] = useState(false)
  if (!consent?.ask || done) return null
  const answer = (yes: boolean) => { setDone(true); void chooseCounting(yes) }
  return (
    <aside aria-label="Visit counting" className="visit-note">
      <p>Count your visit with a cookie? No ads. <Link href="/help#privacy" className="link">More</Link></p>
      <div className="flex gap-2">
        <button type="button" className="btn btn-line btn-sm" onClick={() => answer(false)}>No</button>
        <button type="button" className="btn btn-line btn-sm" onClick={() => answer(true)}>Yes</button>
      </div>
    </aside>
  )
}

/** In the privacy text: see the choice, and change it as easily as it was made. */
export function VisitChoice() {
  const consent = useConsent()
  const [failed, setFailed] = useState(false)
  if (!consent) return null
  const change = async () => setFailed(!(await chooseCounting(!consent.counted)))
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2" aria-live="polite">
      <span>{consent.counted ? 'Your visits are being counted.' : 'Your visits are not being counted.'}</span>
      <button type="button" className="btn btn-line btn-sm" onClick={change}>{consent.counted ? 'Stop counting mine' : 'Count mine'}</button>
      {failed && <span className="small">That didn&apos;t save. Please try again.</span>}
    </p>
  )
}
