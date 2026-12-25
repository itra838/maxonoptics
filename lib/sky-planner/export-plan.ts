// Files and texts that carry the plan to other programs. The columns follow what each one documents:
//  · N.I.N.A.: the CSV its Legacy Sequencer imports ("Pane, RA, DEC, Position Angle (East)").
//  · ASIAIR: the mosaic table its Plan Mode reads from the clipboard.
//  · SharpCap Pro: a custom annotation catalogue, fields separated by "|".
//  · Calendars: iCalendar (RFC 5545).
// Our own code; only the formats are shared.
import { mosaicPanels, type Panel } from '@/lib/astronomy/framing'
import { TYPE_LABEL } from '@/lib/astronomy/catalog'
import type { NightRow } from '@/lib/astronomy/night-plan'
import { filterName } from './session'
import type { SavedTarget } from './target-list'

/** An angle to print, 0 up to 360: 359.998 rounds to 0, not to 360. */
export const angleText = (pa: number, digits: number) => {
  const s = pa.toFixed(digits)
  return Number(s) >= 360 ? (Number(s) - 360).toFixed(digits) : s
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Split into whole units, minutes and seconds with `digits` decimals, carrying any rounding over. */
function parts(v: number, digits: number): { u: number; m: number; s: string } {
  const f = 10 ** digits
  const total = Math.round(Math.abs(v) * 3600 * f)
  const s = (total % (60 * f)) / f
  return { u: Math.floor(total / (3600 * f)), m: Math.floor(total / (60 * f)) % 60, s: s.toFixed(digits).padStart(digits ? 3 + digits : 2, '0') }
}
export const raText = (hours: number) => {
  const p = parts(((hours % 24) + 24) % 24, 1)
  return `${pad(p.u % 24)}h ${pad(p.m)}m ${p.s}s`
}
export const decText = (deg: number) => {
  const p = parts(deg, 0)
  return `${deg < 0 ? '-' : '+'}${pad(p.u)}d ${pad(p.m)}m ${p.s}s`
}

/** A comet or asteroid is only there on one night, so its name in a file says which. */
const datedName = (t: SavedTarget) => (t.placedFor ? `${t.name} (${t.placedFor.replace(/,/g, '')})` : t.name)

/** Every position the camera points at for one target: its panels, or its centre. Empty for the Moon and planets. */
export function pointings(t: SavedTarget): { name: string; ra: number; dec: number; pa: number; panel: Panel | null }[] {
  if (t.ra == null || t.dec == null) return []
  const name = datedName(t)
  if (!t.mosaic || !t.frame || t.frame.circular) return [{ name, ra: t.ra * 15, dec: t.dec, pa: t.pa, panel: null }]
  const { cols, rows, overlap } = t.mosaic
  return mosaicPanels(t.ra * 15, t.dec, [0, 0], t.frame.w, t.frame.h, t.pa, { overlap, grid: [cols, rows] }).map((p, i) => ({ name: `${name} panel ${i + 1}`, ra: p.ra, dec: p.dec, pa: p.pa, panel: p }))
}

// A cell that starts with = + - or @ can run as a formula in a spreadsheet; names never need to.
const cell = (s: string) => {
  const safe = /^[=+\-@]/.test(s) && !/^[+-]\d/.test(s) ? `'${s}` : s
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** CSV for N.I.N.A.'s Legacy Sequencer: one row per target or panel, with its own camera angle. */
export function ninaCsv(targets: readonly SavedTarget[]): string {
  const rows = targets.flatMap(pointings).map((p) => [cell(p.name), raText(p.ra / 15), decText(p.dec), angleText(p.pa, 2)].join(','))
  return ['Pane,RA,DEC,Position Angle (East)', ...rows].join('\r\n') + '\r\n'
}

/** The table ASIAIR's Plan Mode takes from the clipboard, for one target (a single frame is a 1 × 1 mosaic). */
export function asiairText(t: SavedTarget): string | null {
  const list = pointings(t)
  if (!list.length || !t.frame || t.frame.circular) return null
  const w = (t.frame.w * 60).toFixed(2)
  const h = (t.frame.h * 60).toFixed(2)
  const overlap = `${Math.round((t.mosaic?.overlap ?? 0) * 100)}%`
  const rows = list.map((p, i) => {
    const r = parts(p.ra / 15, 0)
    const d = parts(p.dec, 0)
    return `Pane ${i + 1}, ${pad(r.u % 24)}hr ${pad(r.m)}' ${r.s}", ${p.dec < 0 ? '-' : ''}${pad(d.u)}º ${pad(d.m)}' ${d.s}", ${angleText(p.pa, 2)}, ${w}, ${h}, ${overlap}, ${p.panel?.row ?? 1}, ${p.panel?.col ?? 1}`
  })
  return ['Pane, RA, DEC, Position Angle (East), Pane width (arcmins), Pane height (arcmins), Overlap, Row, Column', ...rows].join('\n')
}

/** SharpCap Pro custom catalogue: the targets then show as labels on its live image. */
export function sharpcapCatalogue(targets: readonly SavedTarget[]): string {
  const plain = (s: string) => s.replace(/[|\r\n]/g, ' ').trim()
  const rows = targets
    .filter((t) => t.ra != null && t.dec != null)
    .map((t) => {
      const short = plain(t.id.replace(/^[a-z]+:/, ''))
      return [
        t.id.startsWith('coord:') || t.id.startsWith('ngc:') || t.id.includes(':') ? plain(datedName(t)) : short,
        plain(datedName(t)),
        t.type ? TYPE_LABEL[t.type] : 'Object',
        t.ra!.toFixed(6),
        t.dec!.toFixed(6),
        t.mag == null ? '' : t.mag.toFixed(1),
        t.size ? (t.size[0] / 2).toFixed(2) : '',
        t.size ? (t.size[1] / 2).toFixed(2) : '',
        '',
      ].join('|')
    })
  return ['IDs|Names|Type|RA(decimal hours)|Dec(degrees)|VMag|RMax(arcmin)|RMin(arcmin)|PosAngle', ...rows].join('\r\n') + '\r\n'
}

// ── Calendar ─────────────────────────────────────────────────────────────────────────────────

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/** Lines may be at most 75 bytes; longer ones continue after a line break and a space. */
function fold(line: string): string {
  const enc = new TextEncoder()
  const out: string[] = []
  let cur = ''
  let size = 0
  for (const ch of line) {
    const b = enc.encode(ch).length
    if (size + b > (out.length ? 74 : 75)) {
      out.push(cur)
      cur = ''
      size = 0
    }
    cur += ch
    size += b
  }
  out.push(cur)
  return out.join('\r\n ')
}

/** One event per target, with a reminder before the first (an hour) and before the others (10 minutes). */
export function calendarFile(items: readonly { target: SavedTarget; row: NightRow }[], url: string, now: Date): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MaxonOptics//Sky Explorer//EN', 'CALSCALE:GREGORIAN']
  const used = items.filter((x) => x.row.start && x.row.end).sort((a, b) => a.row.start!.getTime() - b.row.start!.getTime())
  used.forEach(({ target: t, row }, i) => {
    const about = [
      t.shots.map((s) => `${s.count} × ${s.sec} s${filterName(s.filter) && ` ${filterName(s.filter)}`}`).join(', '),
      t.mosaic ? `${t.mosaic.cols} × ${t.mosaic.rows} mosaic` : '',
      row.flip && row.transit ? 'The mount crosses the meridian in this time: plan the flip.' : '',
      t.note,
    ].filter(Boolean)
    lines.push(
      'BEGIN:VEVENT',
      `UID:${t.uid}-${stamp(row.start!)}@maxonoptics`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(row.start!)}`,
      `DTEND:${stamp(row.end!)}`,
      `SUMMARY:${esc(`Observe ${t.name}`)}`,
      ...(about.length ? [`DESCRIPTION:${esc(about.join('\n'))}`] : []),
      `URL:${url}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(i ? `Next: ${t.name}` : `Set up for ${t.name}`)}`,
      `TRIGGER:-PT${i ? 10 : 60}M`,
      'END:VALARM',
      'END:VEVENT',
    )
  })
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
