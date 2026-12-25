'use client'
// Pieces the checks share: choosing files, drawing a picture, and the states of a job.
import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { ACCEPT } from '@/lib/photo-check/formats'
import type { Picture } from '@/lib/photo-check/picture'

export type Job<T> = { state: 'idle' } | { state: 'busy'; what: string } | { state: 'failed'; why: string } | { state: 'ready'; data: T }

export function Drop({ label, help, multiple = false, busy, onFiles, children }: {
  label: string; help: ReactNode; multiple?: boolean; busy?: boolean; onFiles: (f: File[]) => void; children?: ReactNode
}) {
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const take = (list: FileList | null | undefined) => {
    const files = [...(list ?? [])]
    if (files.length) onFiles(multiple ? files : files.slice(0, 1))
  }
  return (
    <div className="ph-drop" data-over={over || undefined}
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false) }}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        if (!busy) take(e.dataTransfer.files)
      }}>
      <div className="bf-actions">
        <button type="button" className="bf-btn bf-tour-next" disabled={busy} aria-describedby={id} onClick={() => input.current?.click()}>{label}</button>
        {children}
      </div>
      <p id={id} className="bf-help">{help}</p>
      {/* Phones hide files with endings they do not know, so there the list is left open. */}
      <input ref={input} type="file" multiple={multiple} accept={typeof navigator !== 'undefined' && /iPhone|iPad|Android/.test(navigator.userAgent) ? undefined : ACCEPT} className="sr-only" tabIndex={-1} aria-label={label} onChange={(e) => {
        take(e.target.files)
        e.target.value = ''
      }} />
    </div>
  )
}

export function Status({ job }: { job: Job<unknown> }) {
  return (
    <p className="ph-status" role="status" data-state={job.state}>
      {job.state === 'busy' ? job.what : job.state === 'failed' ? job.why : ''}
    </p>
  )
}

/** Draws a picture and lays marks over it. Points are given and returned in photo pixels. */
export function PictureView({ picture, width, height, x0 = 0, y0 = 0, label, onPick, children, className = '' }: {
  picture: Picture; /** Size of the shown part, photo pixels */ width: number; height: number; x0?: number; y0?: number
  label: string; onPick?: (x: number, y: number) => void; children?: ReactNode; className?: string
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    canvas.current?.getContext('2d')?.putImageData(new ImageData(picture.rgba, picture.width, picture.height), 0, 0)
  }, [picture])
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    onPick?.(x0 + ((e.clientX - r.left) / r.width) * width, y0 + ((e.clientY - r.top) / r.height) * height)
  }
  return (
    <div className={`ph-view ${className}`} data-pick={onPick ? '' : undefined} onPointerUp={onPick && pick}>
      <canvas ref={canvas} width={picture.width} height={picture.height} role="img" aria-label={label} />
      {children && <svg viewBox={`${x0} ${y0} ${width} ${height}`} preserveAspectRatio="none" aria-hidden>{children}</svg>}
    </div>
  )
}

export const n0 = (v: number) => Math.round(v).toLocaleString('en-US')
export const nx = (v: number, d: number) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })

export async function sample(name: string): Promise<File> {
  const r = await fetch(`/samples/${name}`)
  if (!r.ok) throw new Error('The example photo did not load. Check your connection and try again.')
  return new File([await r.blob()], name)
}
export const why = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.')
export function download(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
