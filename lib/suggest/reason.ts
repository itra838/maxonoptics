// Why a tool sent someone to a product, in the tool's own words and the visitor's own numbers. Kept in this browser
// for a day, so the product page can repeat it and lead back. Nothing is sent anywhere.
import { TOOLS } from '@/lib/store/site'

export interface Reason { handle: string; tool: string; title: string; why: string; free?: string; /** The tool's address, with what was filled in */ back: string; /** The tool is still open in another tab */ tab: boolean; at: number }

const KEY = 'maxonoptics.toolReason.v1'
const DAY = 86_400_000
const MAX = 8

const isReason = (v: unknown): v is Reason => {
  const r = v as Reason | null
  return !!r && ['handle', 'tool', 'title', 'why', 'back'].every((k) => typeof r[k as keyof Reason] === 'string') && typeof r.at === 'number' && r.back.startsWith('/tools/')
}
export function parseReasons(raw: string | null, now = Date.now()): Reason[] {
  try {
    const v: unknown = JSON.parse(raw ?? '[]')
    return Array.isArray(v) ? v.filter(isReason).filter((r) => now - r.at < DAY && r.at <= now).slice(0, MAX) : []
  } catch {
    return []
  }
}

const read = () => { try { return window.localStorage.getItem(KEY) } catch { return null } }

export function rememberReason(handle: string, s: { title: string; why: string; free?: string }, tab = false) {
  const tool = TOOLS.find((t) => window.location.pathname.startsWith(t.href))
  if (!tool) return
  const reason: Reason = { handle, tool: tool.title, title: s.title, why: s.why, free: s.free, back: window.location.pathname + window.location.search, tab, at: Date.now() }
  try {
    window.localStorage.setItem(KEY, JSON.stringify([reason, ...parseReasons(read()).filter((r) => r.handle !== handle)].slice(0, MAX)))
  } catch {
    // Storage blocked: the product page opens without the reason.
  }
}

/** The raw text, so a store snapshot stays the same between reads. */
export const reasonsRaw = read
