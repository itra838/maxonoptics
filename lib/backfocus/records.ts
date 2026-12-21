// Text the user takes away: forum receipt, citation, BibTeX and the assumptions ledger.
import { BK7_INDEX, bracketMatrix, describePort, type OpticalTrain, type TrainAnalysis, type Evidence } from '@/lib/astronomy/backfocus'
import { CATALOG } from './catalog'

export const TOOL_TITLE = 'Backfocus & Optical-Train Reference'
export const UNVERIFIED = '[UNVERIFIED]'

export const fixed = (x: number, digits = 2) => (Math.abs(x) < 0.5 / 10 ** digits ? 0 : x).toFixed(digits)
/** "+0.68", "−0.68" or "0.00", with a true minus sign */
export function signed(x: number, digits = 2): string {
  const s = fixed(Math.abs(x), digits)
  if (Number(s) === 0) return s
  return `${x > 0 ? '+' : '−'}${s}`
}

export const TUNING_NOTE = {
  spacing: 'Backfocus error looks the same in all four corners. Stars stretched along lines from the center (radial) usually mean the sensor is too close. Stars stretched around the center (tangential) usually mean it is too far.',
  other: 'If one side or corner is worse, suspect sensor tilt. If the pattern changes as the telescope moves, suspect flexure. If stars at the center are misshapen too, check collimation, focus and guiding first.',
  test: 'Some designs reverse the radial and tangential signs. Trust the direction that improves all four corners, and refocus after every change.',
}

const EVIDENCE_TEXT: Record<Evidence, string> = {
  manufacturer: 'maker’s page', retailer: 'secondary source', convention: 'nominal or conventional figure', user: 'entered by hand',
}

export interface LedgerEntry {
  claim: string
  basis: string
  verified: boolean
}

export function ledger(train: OpticalTrain, a: TrainAnalysis): LedgerEntry[] {
  const out: LedgerEntry[] = []
  const c = train.corrector
  out.push({
    claim: `${c.name}: ${c.nominalMm === null ? 'working distance unknown' : `${fixed(c.nominalMm)} mm working distance`}`,
    basis: EVIDENCE_TEXT[c.evidence], verified: !a.unverified.includes('corrector'),
  })
  if (c.seatOffsetMm) out.push({ claim: `Seat offset of ${signed(c.seatOffsetMm)} mm from the maker’s datum`, basis: EVIDENCE_TEXT.user, verified: false })
  for (const p of train.parts) {
    const measured = p.measuredMm !== null
    const shown = measured && (train.basis === 'measured' || p.specMm === null) ? p.measuredMm : p.specMm
    out.push({
      claim: `${p.name}: ${shown === null ? 'length unknown' : `${fixed(shown)} mm`}`,
      basis: measured ? `caliper reading, ${fixed(p.measuredMm!)} mm` : EVIDENCE_TEXT[p.evidence],
      verified: !a.unverified.includes(p.uid),
    })
  }
  for (const g of train.glass.filter((x) => x.enabled)) {
    out.push({ claim: `${g.name}: ${g.thicknessMm === null ? 'glass thickness unknown' : `${fixed(g.thicknessMm)} mm of glass`}`, basis: EVIDENCE_TEXT[g.evidence], verified: g.evidence === 'manufacturer' && g.thicknessMm !== null })
    if (train.method === 'exact' && g.host !== 'ahead') {
      out.push({
        claim: `${g.name}: refractive index ${g.refractiveIndex}`,
        basis: g.refractiveIndex === BK7_INDEX ? 'N-BK7 assumed; the maker’s substrate is not stated' : EVIDENCE_TEXT.user, verified: false,
      })
    }
  }
  for (const j of a.joints) {
    if (j.result === 'unverified') out.push({ claim: `${j.fromName} to ${j.toName}: ${describePort(j.rear)} to ${describePort(j.front)}`, basis: 'thread or gender missing', verified: false })
  }
  return out
}

/** Names and notes can come from a link, so neutralise Markdown and keep them on one line. */
const mdText = (s: string) => s.replace(/\s+/g, ' ').replace(/[\\`*_[\]<>|#]/g, (c) => `\\${c}`)
const plainText = (s: string) => s.replace(/\s+/g, ' ')

export function forumReceipt(train: OpticalTrain, a: TrainAnalysis, url: string, format: 'markdown' | 'plain'): string {
  const md = format === 'markdown'
  const t = md ? mdText : plainText
  const head = (s: string) => (md ? `**${s}**` : s)
  const flag = (uid: string) => (a.unverified.includes(uid) ? ` ${UNVERIFIED}` : '')
  const c = train.corrector
  const lines: string[] = [head('Optical train, corrector to sensor')]
  lines.push(`- ${t(c.name)}: ${c.nominalMm === null ? 'unknown' : `${fixed(c.nominalMm)} mm`} working distance${flag('corrector')}`)
  for (const p of train.parts) {
    const useCaliper = train.basis === 'measured' && p.measuredMm !== null
    const length = useCaliper ? p.measuredMm : p.specMm
    const against = useCaliper && p.specMm !== null ? ` (caliper; spec ${fixed(p.specMm)})` : useCaliper ? ' (caliper)' : ''
    lines.push(`- ${t(p.name)}: ${length === null ? 'unknown' : `${fixed(length)} mm`}${against}${flag(p.uid)}`)
  }
  for (const g of train.glass.filter((x) => x.enabled)) {
    lines.push(`- Glass: ${t(g.name)}, ${g.thicknessMm === null ? 'thickness unknown' : `${fixed(g.thicknessMm)} mm`}${g.host === 'ahead' ? ', ahead of the corrector (no shift counted)' : ''}${g.evidence === 'manufacturer' ? '' : ` ${UNVERIFIED}`}`)
  }

  lines.push('', head('Spacing'))
  lines.push(`- Required: ${a.requiredMm === null ? 'unknown' : `${fixed(a.requiredMm)} mm`} (nominal ${a.nominalMm === null ? 'unknown' : fixed(a.nominalMm)}, glass ${signed(a.glassShiftMm)} by ${train.method === 'exact' ? 't(n-1)/n' : 't/3'}${a.seatOffsetMm ? `, seat offset ${signed(-a.seatOffsetMm)}` : ''})`)
  lines.push(`- Assembled: ${a.assembledMm === null ? 'unknown' : `${fixed(a.assembledMm)} mm`}`)
  lines.push(`- Difference: ${a.deltaMm === null ? 'unknown' : `${signed(a.deltaMm)} mm${a.deltaMm > 0.05 ? ' (too long)' : a.deltaMm < -0.05 ? ' (too short)' : ''}`}`)

  if (a.requiredMm !== null) {
    lines.push('', head('Test brackets'))
    const rows = bracketMatrix(a.requiredMm, a.assembledMm)
    const cells = rows.map((r) => [signed(r.offsetMm), fixed(r.targetMm), r.changeMm === null ? 'unknown' : signed(r.changeMm)])
    if (md) {
      lines.push('| Bracket | Train length (mm) | Change from now (mm) |', '| ---: | ---: | ---: |', ...cells.map((r) => `| ${r.join(' | ')} |`))
    } else {
      lines.push(...cells.map(([o, l, ch]) => `${o.padStart(5)} mm   train ${l.padStart(6)} mm   change ${ch.padStart(6)} mm`))
    }
  }

  lines.push('', head('Caveats'))
  for (const f of a.findings) lines.push(`- ${t(f.text)}`)
  if (a.unverified.length) lines.push(`- ${a.unverified.length} published figure${a.unverified.length === 1 ? ' is' : 's are'} not confirmed by a maker’s page or a caliper.`)
  lines.push('- Calculated spacing is a starting point. Corner stars decide.')
  lines.push('', md ? `[Open this train](${url})` : url)
  return lines.join('\n')
}

export function citation(url: string, accessed: string): string {
  return `MaxonOptics. (${CATALOG.revision.slice(0, 4)}). ${TOOL_TITLE} (catalog revision ${CATALOG.revision}) [Web tool]. Maxon Astronomy Suite. Accessed ${accessed}. ${url}`
}

const tex = (s: string) => s.replace(/[&%$#_]/g, (c) => `\\${c}`)

export function bibtex(a: TrainAnalysis, url: string, accessed: string): string {
  const result = a.requiredMm !== null && a.assembledMm !== null
    ? `Required ${fixed(a.requiredMm)} mm, assembled ${fixed(a.assembledMm)} mm. `
    : ''
  return [
    '@misc{maxonoptics_backfocus,',
    '  author       = {{MaxonOptics}},',
    `  title        = {${tex(TOOL_TITLE)}},`,
    `  year         = {${CATALOG.revision.slice(0, 4)}},`,
    '  howpublished = {Maxon Astronomy Suite, web tool},',
    `  note         = {Catalog revision ${CATALOG.revision}. ${result}${a.unverified.length} length figure(s) unverified},`,
    `  url          = {${url}},`,
    `  urldate      = {${accessed}}`,
    '}',
  ].join('\n')
}
