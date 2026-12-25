'use client'
// Under the rotation slider: which way and how far to turn the camera to match the plan.
import Link from 'next/link'
import { useState, useSyncExternalStore } from 'react'
import { ANGLE_OK, cameraTurn, LAST_PHOTO_KEY, parseSolvedPhoto } from '@/lib/astronomy/camera-angle'
import { useFeature } from '@/lib/sky-planner/features'
import { Choice, Note } from './FeatureSheet'

const read = () => {
  try {
    return window.localStorage.getItem(LAST_PHOTO_KEY)
  } catch {
    return null
  }
}
const listen = (cb: () => void) => {
  window.addEventListener('storage', cb)
  return () => window.removeEventListener('storage', cb)
}

export function CameraTurn({ planned }: { planned: number }) {
  const shown = useFeature('camera-angle')
  const last = parseSolvedPhoto(useSyncExternalStore(listen, read, () => null))
  const [typed, setTyped] = useState<string | null>(null)
  const [flip, setFlip] = useState<boolean | null>(null)
  if (!shown) return null
  const text = typed ?? (last ? String(Math.round(last.pa * 10) / 10) : '')
  const angle = text.trim() === '' ? NaN : Number(text.replace(',', '.').replace('°', ''))
  const ok = Number.isFinite(angle) && Math.abs(angle) <= 360
  const mirrored = flip ?? (typed == null && last ? last.mirrored : false)
  const turn = ok ? cameraTurn(angle, planned, mirrored) : null
  const from = typed == null && last
  return (
    <details className="mt-2 text-[12.5px]" open={!!last || undefined}>
      <summary className="cursor-pointer text-[var(--sp-text-2)]">Turn the camera to this angle</summary>
      <div className="mt-2 space-y-2.5 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-panel-2)] p-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="sp-label block">Angle of your last photo</span>
            <input type="text" inputMode="decimal" value={text} onChange={(e) => setTyped(e.target.value)} placeholder="84.5" aria-invalid={text.trim() !== '' && !ok} className="sp-input sp-num mt-1 w-28" />
          </label>
          <Choice label="How the photo shows the sky" value={mirrored ? 1 : 0} onChange={(v) => setFlip(v === 1)} options={[[0, 'Normal'], [1, 'Mirrored']]} />
        </div>
        {turn ? (
          <p role="status" className="text-[14px] text-pretty">
            {turn.way ? (
              <>
                Turn the camera <strong className="sp-num">{turn.deg.toFixed(turn.deg < 10 ? 1 : 0)}°</strong> <strong>{turn.way}</strong>, seen from behind it.
              </>
            ) : (
              <>The camera is at the planned angle, within {ANGLE_OK}°.</>
            )}
          </p>
        ) : (
          text.trim() !== '' && <p className="text-[var(--sp-warn)]">Type an angle between 0 and 360.</p>
        )}
        <Note>
          {from ? `Read from ${last!.name || 'the last photo you checked'}. ` : <>Take a short photo and find its angle with a plate-solving app, or open it in <Link href="/tools/photo-check" className="underline underline-offset-2">Check my photo</Link>. </>}
          Then take another photo and check again. If the angle moved the wrong way, choose Mirrored. A half turn makes no difference to the frame.
        </Note>
      </div>
    </details>
  )
}
