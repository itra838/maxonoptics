'use client'
// Opening a photo of one star, and choosing the star. The focus mask and the mirror check both need it.
import { useRef, useState, type ReactNode } from 'react'
import { ask } from '@/lib/photo-check/client'
import type { StarPhoto, StarView } from '@/lib/photo-check/worker'
import { Drop, PictureView, Status, sample, why, type Job } from './parts'

export interface Read<R> { file: File; photo: StarPhoto; view: StarView; reading: R; example: boolean; /** Counts opened photos, so a second look at the same one is not a new try */ nr: number }

export function useStar<R>(read: (file: File, at: { x: number; y: number } | null) => Promise<{ view: StarView; reading: R }>) {
  const [job, setJob] = useState<Job<null>>({ state: 'idle' })
  const [got, setGot] = useState<Read<R> | null>(null)
  const turn = useRef(0)
  const go = async (what: string, get: () => Promise<Read<R>>) => {
    const mine = ++turn.current
    setJob({ state: 'busy', what })
    try {
      const next = await get()
      if (mine !== turn.current) return
      setGot(next)
      setJob({ state: 'ready', data: null })
    } catch (e) {
      if (mine === turn.current) setJob({ state: 'failed', why: why(e) })
    }
  }
  return {
    job, got,
    open: (get: () => Promise<File>, example: boolean) => go('Reading the star', async () => {
      const file = await get()
      return { file, photo: await ask('star', { file }), ...(await read(file, null)), example, nr: turn.current }
    }),
    pick: (x: number, y: number) => got && void go('Reading the star', async () => ({ ...got, ...(await read(got.file, { x, y })) })),
  }
}

export function StarPicker<R>({ star: { job, got, open, pick }, label, help, example, overlay }: {
  star: ReturnType<typeof useStar<R>>; label: string; help: ReactNode; example: string; overlay: (g: Read<R>) => ReactNode
}) {
  const busy = job.state === 'busy'
  const side = got ? 2 * got.view.r + 1 : 0
  return (
    <>
      <Drop label={label} busy={busy} help={help} onFiles={([f]) => void open(async () => f, false)}>
        <button type="button" className="bf-btn" disabled={busy} onClick={() => void open(() => sample(example), true)}>Try an example</button>
      </Drop>
      <Status job={job} />
      {got && (
        <div className="ph-star" aria-busy={busy}>
          <PictureView className="ph-close" picture={got.view.picture} width={side} height={side} x0={-got.view.r} y0={-got.view.r} label="The star, enlarged, with what was found drawn over it">{overlay(got)}</PictureView>
          <div>
            <PictureView picture={got.photo.picture} width={got.photo.width} height={got.photo.height} label={`The whole photo ${got.photo.name}`} onPick={pick}>
              <rect x={got.view.x - got.view.r} y={got.view.y - got.view.r} width={side} height={side} fill="none" stroke="#8fb2ff" strokeWidth={got.photo.width / 200} />
            </PictureView>
            <p className="bf-help">{got.example ? 'Example, computed by us rather than photographed' : got.photo.name}. Wrong star? Click the right one.</p>
          </div>
        </div>
      )}
    </>
  )
}
