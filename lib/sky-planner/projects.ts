'use client'
// Projects: targets photographed over several nights. Each holds the hours wanted per filter and a log
// of what was shot. Kept on this device; the only way out is the visitor's own backup file.
import { deviceStore } from './device-store'
import { newUid } from './target-list'

export interface ProjectGoal {
  filter: string
  hours: number
}
export interface ProjectNight {
  uid: string
  /** evening the night began, YYYY-MM-DD */
  date: string
  filter: string
  sec: number
  /** photos kept */
  count: number
}
export interface Project {
  uid: string
  /** the planner's id of the target */
  id: string
  name: string
  /** YYYY-MM-DD */
  started: string
  goals: ProjectGoal[]
  nights: ProjectNight[]
  done: boolean
}

export const PROJECTS_KEY = 'maxon.skyPlanner.projects.v1'
export const MAX_PROJECTS = 60
export const MAX_NIGHTS = 400
export const MAX_GOALS = 8

const num = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null)
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '')
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null)

export function cleanNight(raw: unknown): ProjectNight | null {
  const r = raw as Partial<ProjectNight> | null
  const date = day(r?.date)
  const sec = num(r?.sec, 0.001, 7200)
  const count = num(r?.count, 1, 100000)
  return r && date && sec && count ? { uid: text(r.uid, 30) || newUid(), date, filter: text(r.filter, 20) || 'None', sec, count: Math.round(count) } : null
}

export function parseProjects(raw: unknown): Project[] {
  const list = (raw as { version?: number; projects?: unknown } | null)?.projects
  if ((raw as { version?: number } | null)?.version !== 1 || !Array.isArray(list)) return []
  return list.slice(0, MAX_PROJECTS).flatMap((p: Partial<Project> | null) => {
    const id = text(p?.id, 60)
    const name = text(p?.name, 80)
    if (!p || !id || !name) return []
    const seen = new Set<string>()
    const goals = (Array.isArray(p.goals) ? p.goals : []).flatMap((g) => {
      const filter = text(g?.filter, 20) || 'None'
      const hours = num(g?.hours, 0.1, 2000)
      if (!hours || seen.has(filter)) return []
      seen.add(filter)
      return [{ filter, hours }]
    })
    const nights = (Array.isArray(p.nights) ? p.nights : []).slice(0, MAX_NIGHTS).flatMap((n) => cleanNight(n) ?? [])
    return [{ uid: text(p.uid, 30) || newUid(), id, name, started: day(p.started) ?? '2026-01-01', goals: goals.slice(0, MAX_GOALS), nights, done: p.done === true }]
  })
}

const NONE: Project[] = []
const store = deviceStore<Project[]>(PROJECTS_KEY, parseProjects, NONE)
export const useProjects = store.use
const write = (projects: Project[]) => store.set({ version: 1, projects } as never)

/** Start a project, or add these goals to the open one for the same target. Null when there is no room. */
export function startProject(p: { id: string; name: string; goals: ProjectGoal[]; today: string }): string | null {
  const all = store.get()
  const open = all.find((x) => x.id === p.id && !x.done)
  if (open) {
    const goals = [...open.goals.filter((g) => !p.goals.some((n) => n.filter === g.filter)), ...p.goals].slice(0, MAX_GOALS)
    write(all.map((x) => (x === open ? { ...x, goals } : x)))
    return open.uid
  }
  if (all.length >= MAX_PROJECTS) return null
  const uid = newUid()
  write([{ uid, id: p.id, name: p.name, started: p.today, goals: p.goals, nights: [], done: false }, ...all])
  return uid
}
export const patchProject = (uid: string, patch: Partial<Omit<Project, 'uid'>>) => write(store.get().map((p) => (p.uid === uid ? { ...p, ...patch } : p)))
export const removeProject = (uid: string) => write(store.get().filter((p) => p.uid !== uid))
/** Log photos of one night; the same night, filter and length adds up. False when the project is full. */
export function logNight(uid: string, night: Omit<ProjectNight, 'uid'>): boolean {
  const p = store.get().find((x) => x.uid === uid)
  const n = cleanNight(night)
  if (!p || !n) return false
  const same = p.nights.find((x) => x.date === n.date && x.filter === n.filter && x.sec === n.sec)
  if (!same && p.nights.length >= MAX_NIGHTS) return false
  patchProject(uid, { nights: same ? p.nights.map((x) => (x === same ? { ...x, count: Math.min(100000, x.count + n.count) } : x)) : [n, ...p.nights].sort((a, b) => b.date.localeCompare(a.date)) })
  return true
}

export interface FilterProgress {
  filter: string
  hours: number
  goal: number | null
}
/** Hours per filter, in the order of the goals, then whatever else was shot. */
export function progress(p: Pick<Project, 'goals' | 'nights'>): { rows: FilterProgress[]; hours: number; goal: number; left: number; nights: number } {
  const got = new Map<string, number>()
  for (const n of p.nights) got.set(n.filter, (got.get(n.filter) ?? 0) + (n.sec * n.count) / 3600)
  const rows: FilterProgress[] = p.goals.map((g) => ({ filter: g.filter, hours: got.get(g.filter) ?? 0, goal: g.hours }))
  for (const [filter, hours] of got) if (!p.goals.some((g) => g.filter === filter)) rows.push({ filter, hours, goal: null })
  return {
    rows,
    hours: rows.reduce((a, r) => a + r.hours, 0),
    goal: rows.reduce((a, r) => a + (r.goal ?? 0), 0),
    left: rows.reduce((a, r) => a + Math.max(0, (r.goal ?? 0) - r.hours), 0),
    nights: new Set(p.nights.map((n) => n.date)).size,
  }
}
