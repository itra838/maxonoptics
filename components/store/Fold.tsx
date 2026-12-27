'use client'
// On a phone, a long section shows its start and a button for the rest. On a wide screen it is always open.
// Everything stays in the page, so find-in-page, links and search engines still reach it.
import { useId, useState } from 'react'

export function Fold({ label, height = 420, children }: { label: string; height?: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  // Tall enough for everything means there is nothing to fold.
  if (height >= 2000) return children
  return (
    <div className="fold" data-open={open || undefined} style={{ '--fold': `${height}px` } as React.CSSProperties}>
      <div id={id} className="fold-in" onFocus={() => setOpen(true)}>{children}</div>
      {!open && <button type="button" className="btn btn-line fold-btn" aria-controls={id} aria-expanded={false} onClick={() => setOpen(true)}>{label}</button>}
    </div>
  )
}
