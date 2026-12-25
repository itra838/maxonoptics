'use client'
// Projects: how many hours each target has per filter, night after night, and what is still missing.
import { useState } from 'react'
import { Frame, Plus, Trash2, X } from 'lucide-react'
import { logNight, patchProject, progress, removeProject, startProject, useProjects, type Project } from '@/lib/sky-planner/projects'
import { panelCount } from '@/lib/sky-planner/session'
import type { SavedTarget } from '@/lib/sky-planner/target-list'

const FILTERS = ['None', 'L', 'R', 'G', 'B', 'Hα', 'OIII', 'SII', 'Dual-band']
const show = (f: string) => (f === 'None' ? 'No filter' : f)
const hrs = (h: number) => (h > 0 && h < 0.1 ? 'under 0.1' : h >= 20 ? String(Math.round(h)) : String(Math.round(h * 10) / 10))
const dayText = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })

function LogForm({ project, target, today, onDone }: { project: Project; target: SavedTarget | undefined; today: string; onDone: () => void }) {
  const planned = target?.shots ?? []
  const last = project.nights[0]
  const first = planned[0]
  const [filter, setFilter] = useState(first?.filter ?? last?.filter ?? project.goals[0]?.filter ?? 'None')
  const plan = planned.find((s) => s.filter === filter)
  const [bad, setBad] = useState<string | null>(null)
  return (
    <form
      className="mt-3 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3"
      onSubmit={(e) => {
        e.preventDefault()
        const d = new FormData(e.currentTarget)
        const ok = logNight(project.uid, { date: String(d.get('date')), filter, sec: Number(d.get('sec')), count: Number(d.get('count')) })
        if (ok) onDone()
        else setBad('Check the date, the seconds (up to 7,200) and the number of photos.')
      }}
    >
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <label className="block min-w-0"><span className="sp-label">Night of</span><input name="date" type="date" className="sp-input sp-num mt-1" defaultValue={today} max={today} required /></label>
        <label className="block min-w-0">
          <span className="sp-label">Filter</span>
          <select className="sp-select mt-1" value={filter} onChange={(e) => setFilter(e.target.value)}>
            {[...new Set([...FILTERS, ...project.goals.map((g) => g.filter), filter])].map((f) => <option key={f} value={f}>{show(f)}</option>)}
          </select>
        </label>
        <label className="block min-w-0"><span className="sp-label">Seconds each</span><input key={`s${filter}`} name="sec" type="number" inputMode="decimal" min={0.001} max={7200} step="any" className="sp-input sp-num mt-1" defaultValue={plan?.sec ?? last?.sec ?? 120} required /></label>
        <label className="block min-w-0"><span className="sp-label">Photos kept</span><input key={`c${filter}`} name="count" type="number" inputMode="numeric" min={1} max={100000} className="sp-input sp-num mt-1" defaultValue={plan ? plan.count * (target ? panelCount(target) : 1) : ''} required /></label>
      </div>
      {bad && <p role="alert" className="mt-2 text-[12.5px] text-[var(--sp-bad)]">{bad}</p>}
      <div className="mt-3 flex gap-2">
        <button type="submit" className="sp-btn sp-btn-sm sp-btn-primary">Add to the project</button>
        <button type="button" className="sp-btn sp-btn-sm" onClick={onDone}>Cancel</button>
      </div>
    </form>
  )
}

function Goals({ project }: { project: Project }) {
  const free = FILTERS.filter((f) => !project.goals.some((g) => g.filter === f))
  const put = (goals: Project['goals']) => patchProject(project.uid, { goals })
  return (
    <div className="mt-2 space-y-2">
      {project.goals.map((g) => (
        <div key={g.filter} className="flex items-center gap-2">
          <span className="w-20 shrink-0 text-[13px]">{show(g.filter)}</span>
          <input type="number" inputMode="decimal" min={0.1} max={2000} step={0.5} className="sp-input sp-num max-w-24" aria-label={`Hours wanted, ${show(g.filter)}`} defaultValue={g.hours} onChange={(e) => { const h = Number(e.target.value); if (h >= 0.1 && h <= 2000) put(project.goals.map((x) => (x.filter === g.filter ? { ...x, hours: h } : x))) }} />
          <span className="text-[12px] text-[var(--sp-text-3)]">hours</span>
          <button type="button" className="sp-btn sp-btn-icon ml-auto" aria-label={`Remove the ${show(g.filter)} goal`} onClick={() => put(project.goals.filter((x) => x.filter !== g.filter))}><X className="size-3.5" aria-hidden /></button>
        </div>
      ))}
      {free.length > 0 && project.goals.length < 8 && (
        <select className="sp-select max-w-52" aria-label="Add a goal for another filter" value="" onChange={(e) => e.target.value && put([...project.goals, { filter: e.target.value, hours: 2 }])}>
          <option value="">Add a filter</option>
          {free.map((f) => <option key={f} value={f}>{show(f)}</option>)}
        </select>
      )}
    </div>
  )
}

function Card({ project, target, today, onOpen }: { project: Project; target: SavedTarget | undefined; today: string; onOpen: (id: string) => void }) {
  const [open, setOpen] = useState<'log' | null>(null)
  const [sure, setSure] = useState(false)
  const x = progress(project)
  const share = x.goal ? Math.min(1, (x.goal - x.left) / x.goal) : 0
  return (
    <li className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-panel-2)] p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold">{project.name}</p>
          <p className="text-[13px] text-pretty text-[var(--sp-text-2)]">
            <span className="sp-num">{hrs(x.hours)} h</span> from {x.nights === 1 ? '1 night' : `${x.nights} nights`}
            {x.goal ? (x.left > 0.04 ? <> · <span className="sp-num">{hrs(x.left)} h</span> to go</> : ' · all goals reached') : ''}
          </p>
        </div>
        <button type="button" className="sp-btn sp-btn-icon shrink-0" aria-label={`Frame ${project.name}`} title="Framing" onClick={() => onOpen(project.id)}><Frame className="size-3.5" aria-hidden /></button>
      </div>
      {x.rows.length > 0 && (
        <ul className="mt-2.5 space-y-2">
          {x.rows.map((r) => {
            const part = r.goal ? Math.min(1, r.hours / r.goal) : 0
            return (
              <li key={r.filter}>
                <div className="flex justify-between gap-3 text-[12.5px]">
                  <span>{show(r.filter)}</span>
                  <span className="sp-num text-[var(--sp-text-2)]">{hrs(r.hours)}{r.goal ? ` of ${hrs(r.goal)}` : ''} h</span>
                </div>
                {r.goal != null && (
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--sp-border)]" role="progressbar" aria-label={show(r.filter)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)}>
                    <div className="h-full rounded-full" style={{ width: `${part * 100}%`, background: part >= 1 ? 'var(--sp-good)' : 'var(--sp-accent)' }} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {open === 'log' ? (
        <LogForm project={project} target={target} today={today} onDone={() => setOpen(null)} />
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="sp-btn sp-btn-sm" onClick={() => setOpen('log')}><Plus className="size-3.5" aria-hidden />Add a night</button>
          <button type="button" className="sp-btn sp-btn-sm" onClick={() => patchProject(project.uid, { done: !project.done })}>{project.done ? 'Work on it again' : share >= 1 ? 'Mark as finished' : 'Finish early'}</button>
        </div>
      )}
      <details className="mt-3 text-[13px]">
        <summary className="cursor-pointer text-[var(--sp-text-2)]">Goals and nights</summary>
        <Goals project={project} />
        {project.nights.length > 0 && (
          <ul className="mt-3 divide-y divide-[var(--sp-border)]" aria-label="Nights">
            {project.nights.map((n) => (
              <li key={n.uid} className="flex items-center justify-between gap-2 py-1">
                <span className="text-[12.5px]"><span className="sp-num">{dayText(n.date)}</span> · {show(n.filter)} · <span className="sp-num">{n.count} × {n.sec} s</span></span>
                <button type="button" className="sp-btn sp-btn-icon shrink-0" aria-label={`Remove ${dayText(n.date)}, ${show(n.filter)}`} onClick={() => patchProject(project.uid, { nights: project.nights.filter((m) => m.uid !== n.uid) })}><X className="size-3.5" aria-hidden /></button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3">
          {sure ? (
            <span className="flex flex-wrap items-center gap-2">
              <button type="button" className="sp-btn sp-btn-sm" onClick={() => removeProject(project.uid)}>Yes, remove it and its {x.nights === 1 ? 'night' : 'nights'}</button>
              <button type="button" className="sp-btn sp-btn-sm" onClick={() => setSure(false)}>Keep it</button>
            </span>
          ) : (
            <button type="button" className="sp-btn sp-btn-sm" onClick={() => (project.nights.length ? setSure(true) : removeProject(project.uid))}><Trash2 className="size-3.5" aria-hidden />Remove this project</button>
          )}
        </div>
      </details>
    </li>
  )
}

export function Projects({ targets, today, onOpen }: { targets: SavedTarget[]; today: string; onOpen: (id: string) => void }) {
  const all = useProjects()
  const open = all.filter((p) => !p.done)
  const done = all.filter((p) => p.done)
  const fresh = targets.filter((t) => t.ra != null && !open.some((p) => p.id === t.id))
  const card = (p: Project) => <Card key={p.uid} project={p} target={targets.find((t) => t.id === p.id)} today={today} onOpen={onOpen} />
  return (
    <section aria-label="Projects" className="space-y-3">
      <p className="max-w-[70ch] text-[13.5px] text-pretty text-[var(--sp-text-2)]">
        One good photo often takes several nights. Set the hours you want per filter, add what you shot after each night, and see what is still missing.
      </p>
      {open.length > 0 && <ol className="space-y-2.5">{open.map(card)}</ol>}
      {fresh.length > 0 && (
        <div>
          <p className="sp-label">Start with a target from your list</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {fresh.slice(0, 12).map((t) => (
              <button key={t.uid} type="button" className="sp-btn sp-btn-sm" onClick={() => startProject({ id: t.id, name: t.name, today, goals: t.shots.length ? [...new Map(t.shots.map((s) => [s.filter || 'None', { filter: s.filter || 'None', hours: Math.max(0.5, Math.round(((s.sec * s.count * panelCount(t)) / 3600) * 2) / 2) }])).values()] : [{ filter: 'None', hours: 4 }] })}>
                <Plus className="size-3.5" aria-hidden />{t.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {!all.length && !fresh.length && <p className="py-4 text-center text-[13.5px] text-[var(--sp-text-3)]">Frame any galaxy, nebula or cluster, go on to its Photos step, and choose “Track it over several nights”.</p>}
      {done.length > 0 && (
        <details>
          <summary className="cursor-pointer text-[13.5px] text-[var(--sp-text-2)]">Finished ({done.length})</summary>
          <ol className="mt-2 space-y-2.5">{done.map(card)}</ol>
        </details>
      )}
    </section>
  )
}
