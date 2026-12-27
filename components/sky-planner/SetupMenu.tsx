'use client'
// "My gear and places": switch telescope or observing place with one press, name them, and move
// everything to another device with a backup file.
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Camera, Check, Download, Eye, FolderOpen, MapPin, Pencil, Trash2, X } from 'lucide-react'
import type { Hardware, PlannerProfile } from '@/lib/astronomy/types'
import { rigActions, useCatalogue, useRig } from '@/components/store/client'
import { rigFromHardware } from '@/lib/suite/gear-link'
import { makeBackup, readBackup, removeSetup, renameSetup, sameGear, samePlace, useSetups, type Setups } from '@/lib/sky-planner/setups'

/** The numbers behind a name. */
const gearLine = (h: Hardware) =>
  h.mode === 'naked-eye' ? '' : `${Math.round(h.apertureMm)} mm, f/${(h.focalLengthMm / Math.max(1, h.apertureMm)).toFixed(1)}${h.mode === 'imaging' ? `, ${h.pixelUm} µm pixels` : `, ${h.eyepieceFocalMm} mm eyepiece`}`

function Row({ kind, uid, name, sub, active, only, icon, onUse, onRename }: { kind: keyof Setups; uid: string; name: string; sub: string; active: boolean; only: boolean; icon: React.ReactNode; onUse: () => void; onRename: (name: string) => void }) {
  const [naming, setNaming] = useState(false)
  return (
    <li className="flex items-center gap-2 border-b border-[var(--sp-border)] py-2 last:border-0">
      {naming ? (
        <form
          className="flex min-w-0 flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const next = String(new FormData(e.currentTarget).get('name') ?? '').trim()
            if (next) {
              renameSetup(kind, uid, next)
              if (active) onRename(next)
            }
            setNaming(false)
          }}
        >
          <input name="name" className="sp-input" defaultValue={name} maxLength={60} aria-label="Name" autoFocus />
          <button type="submit" className="sp-btn sp-btn-field">Save</button>
        </form>
      ) : (
        <>
          <button type="button" role="radio" aria-checked={active} onClick={onUse} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg px-1.5 text-left hover:bg-[var(--sp-panel-2)]">
            <span className="shrink-0 text-[var(--sp-text-3)]">{active ? <Check className="size-4 text-[var(--sp-accent-hi)]" aria-hidden /> : icon}</span>
            <span className="min-w-0">
              <span className="block text-[14px] font-medium [overflow-wrap:anywhere]">{name}</span>
              <span className="block text-[12px] text-[var(--sp-text-3)]">{active ? `In use${sub ? ' · ' : ''}` : ''}{sub}</span>
            </span>
          </button>
          <button type="button" className="sp-btn sp-btn-icon shrink-0" aria-label={`Rename ${name}`} onClick={() => setNaming(true)}><Pencil className="size-3.5" aria-hidden /></button>
          <button type="button" className="sp-btn sp-btn-icon shrink-0" aria-label={`Remove ${name}`} disabled={active || only} onClick={() => removeSetup(kind, uid)}><Trash2 className="size-3.5" aria-hidden /></button>
        </>
      )}
    </li>
  )
}

/** Hands the gear in use to the store's My rig, with one press. */
function ToStore({ hardware }: { hardware: Hardware }) {
  const rig = useRig()
  const all = useCatalogue(hardware.mode !== 'naked-eye')
  if (hardware.mode === 'naked-eye' || !all || !rig.ready) return null
  const found = rigFromHardware(hardware, all, rig.items)
  const some = found.handles.length + found.own.length > 0
  return (
    <div className="mt-3 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-panel-2)] p-3.5">
      <p className="text-[13px] text-pretty text-[var(--sp-text-2)]" role="status">{some ? 'Shopping for something? Put this gear in My rig, and every product in the store says whether it fits.' : 'This gear is in My rig, so every product in the store says whether it fits.'}{found.left && ` ${found.left}`}</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {some ? <button type="button" className="sp-btn sp-btn-sm" onClick={() => rigActions.merge(found.handles, found.own)}>Use this gear in the store</button> : <Link href="/rig" className="sp-btn sp-btn-sm">Open My rig</Link>}
      </div>
    </div>
  )
}

export function SetupMenu({ profile, onUse, onRename, onAdd, onClose }: { profile: PlannerProfile; onUse: (p: Partial<Pick<PlannerProfile, 'hardware' | 'location'>>) => void; onRename: (p: Partial<Pick<PlannerProfile, 'hardware' | 'location'>>) => void; onAdd: (step: 0 | 2) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  const { gear, places } = useSetups()
  const [found, setFound] = useState<{ made: Date | null; entries: [string, string][] } | null>(null)
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null)
  const save = () => {
    const url = URL.createObjectURL(new Blob([makeBackup(window.localStorage, new Date())], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `maxon-tools-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    setNote({ text: 'Saved. The file holds your observing places, so share it only with people you trust.' })
  }
  const open = async (f: File | undefined) => {
    if (!f) return
    const got = f.size > 5_000_000 ? null : readBackup(await f.text().catch(() => ''))
    setFound(got)
    setNote(got ? null : { text: 'That is not a backup file from these tools.', bad: true })
  }
  const restore = () => {
    try {
      for (const [k, v] of found!.entries) window.localStorage.setItem(k, v)
      window.location.reload()
    } catch {
      setNote({ text: 'This browser did not allow saving, so nothing more was restored.', bad: true })
    }
  }
  return (
    <dialog
      ref={ref}
      aria-labelledby="sp-setups-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className="sp-sheet m-auto w-[min(560px,calc(100vw-24px))] rounded-2xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel)] p-0 text-[var(--sp-text)] shadow-[0_30px_80px_-20px_rgb(0_0_0_/_0.9)]"
    >
      <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[var(--sp-border)] bg-[var(--sp-panel)] px-4 py-3 sm:px-5">
        <h2 id="sp-setups-title" className="text-[18px] font-semibold tracking-[-0.01em]">My gear and places</h2>
        <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="sp-btn sp-btn-icon shrink-0"><X className="size-4" aria-hidden /></button>
      </header>
      <div className="space-y-5 p-4 sm:p-5">
        <section aria-labelledby="sp-setups-gear">
          <div className="flex items-center justify-between gap-3">
            <h3 id="sp-setups-gear" className="text-[14px] font-semibold">Gear</h3>
            <button type="button" className="sp-btn sp-btn-sm" onClick={() => onAdd(2)}>Add gear</button>
          </div>
          <ul className="mt-1" role="radiogroup" aria-labelledby="sp-setups-gear">
            {gear.map((g) => (
              <Row key={g.uid} kind="gear" uid={g.uid} name={g.name} sub={gearLine(g.hardware)} active={sameGear(g.hardware, profile.hardware)} only={gear.length < 2} icon={g.hardware.mode === 'imaging' ? <Camera className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />} onUse={() => onUse({ hardware: g.hardware })} onRename={(label) => onRename({ hardware: { ...profile.hardware, label } })} />
            ))}
          </ul>
          <ToStore hardware={profile.hardware} />
        </section>
        <section aria-labelledby="sp-setups-places">
          <div className="flex items-center justify-between gap-3">
            <h3 id="sp-setups-places" className="text-[14px] font-semibold">Places</h3>
            <button type="button" className="sp-btn sp-btn-sm" onClick={() => onAdd(0)}>Add a place</button>
          </div>
          <ul className="mt-1" role="radiogroup" aria-labelledby="sp-setups-places">
            {places.map((l) => (
              <Row key={l.uid} kind="places" uid={l.uid} name={l.name} sub={`Bortle ${l.location.bortle}${l.location.horizon ? ' · own horizon' : ''}`} active={samePlace(l.location, profile.location)} only={places.length < 2} icon={<MapPin className="size-4" aria-hidden />} onUse={() => onUse({ location: l.location })} onRename={(label) => onRename({ location: { ...profile.location, label } })} />
            ))}
          </ul>
          <p className="mt-1.5 text-[12px] text-[var(--sp-text-3)]">Each place keeps its own light pollution and horizon.</p>
        </section>
        <section aria-labelledby="sp-setups-backup" className="border-t border-[var(--sp-border)] pt-4">
          <h3 id="sp-setups-backup" className="text-[14px] font-semibold">Move to another device</h3>
          <p className="mt-1 text-[13px] text-pretty text-[var(--sp-text-2)]">Everything here is kept on this device only. Save it to a file and open that file on your other device. It covers your list, projects, gear, places and the saved data of our other tools.</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button type="button" className="sp-btn sp-btn-sm" onClick={save}><Download className="size-3.5" aria-hidden />Save a backup file</button>
            <button type="button" className="sp-btn sp-btn-sm" onClick={() => file.current?.click()}><FolderOpen className="size-3.5" aria-hidden />Open a backup file</button>
            <input ref={file} type="file" accept=".json,application/json" className="hidden" aria-label="Backup file" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = '' }} />
          </div>
          {found && (
            <div role="alert" className="mt-3 rounded-xl border border-[var(--sp-accent)] bg-[var(--sp-accent-soft)] p-3.5">
              <p className="text-[13.5px] text-pretty">Replace what is saved on this device with the backup{found.made ? ` from ${found.made.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}` : ''}? What it replaces cannot be brought back.</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button type="button" className="sp-btn sp-btn-sm sp-btn-primary" onClick={restore}>Replace with the backup</button>
                <button type="button" className="sp-btn sp-btn-sm" onClick={() => setFound(null)}>Keep what I have</button>
              </div>
            </div>
          )}
          {note && <p role={note.bad ? 'alert' : 'status'} className="mt-2 text-[12.5px]" style={{ color: note.bad ? 'var(--sp-bad)' : 'var(--sp-text-2)' }}>{note.text}</p>}
        </section>
      </div>
    </dialog>
  )
}
