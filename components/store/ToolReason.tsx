'use client'
// On a product page: why the tool the visitor came from suggested this, and the way back to it.
import Link from 'next/link'
import { useMemo, useSyncExternalStore } from 'react'
import { ArrowLeft } from 'lucide-react'
import { parseReasons, reasonsRaw } from '@/lib/suggest/reason'

const never = () => () => {}

export function ToolReason({ handle }: { handle: string }) {
  const raw = useSyncExternalStore(never, reasonsRaw, () => null)
  const r = useMemo(() => parseReasons(raw).find((x) => x.handle === handle), [raw, handle])
  if (!r) return null
  return (
    <aside aria-label={`Why ${r.tool} suggested this`} className="mt-4 rounded-md bg-[var(--wash)] p-3.5">
      <p className="small dim">Suggested by {r.tool}</p>
      <p className="mt-0.5 font-[650]">{r.title}</p>
      <p className="small mt-1">{r.why}</p>
      {r.tab ? <p className="small dim mt-2">{r.tool} is still open in your other tab.</p> : <p className="mt-2"><Link href={r.back} className="link small inline-flex min-h-8 items-center gap-1.5 font-[600]"><ArrowLeft className="size-4" strokeWidth={2} aria-hidden />Back to {r.tool}</Link></p>}
    </aside>
  )
}
