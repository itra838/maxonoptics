// Backfocus and optical-train math. Pure and deterministic: no catalog, React or browser access.
//
// Conventions
//   - Lengths are axial, in mm, shoulder to shoulder. Male threads disappear inside the next part.
//   - Parts are ordered from the correcting optic to the sensor. The last part is normally the camera.
//   - difference = assembled − required. Positive means the train is too long, negative too short.

/** Refractive index of Schott N-BK7 at the d line (587.6 nm). */
export const BK7_INDEX = 1.5168

export const BRACKET_OFFSETS = [-1, -0.5, -0.25, 0, 0.25, 0.5, 1] as const

/** Common extension rings and shims, in mm. The thinnest one sets the resolution of any suggestion. */
export const RING_SIZES_MM = [20, 15, 10, 5, 2, 1, 0.5, 0.3, 0.2, 0.1] as const

/** A caliper reading further than this from the published figure usually includes a thread or lip. */
export const CALIPER_SUSPECT_MM = 1

export type ThreadName = 'M42' | 'M48' | 'M54' | 'M63' | 'M68' | 'SCT' | 'BOLT' | 'OTHER'
export type Gender = 'male' | 'female'
export interface Port {
  thread: ThreadName | null
  gender: Gender | null
}

export type PartKind = 'spacer' | 'adapter' | 'shim' | 'tilt' | 'oag' | 'rotator' | 'wheel' | 'drawer' | 'camera'
/** Where a figure comes from. Only 'manufacturer' counts as verified without a caliper. */
export type Evidence = 'manufacturer' | 'retailer' | 'convention' | 'user'
export type GlassMethod = 'exact' | 'third'
/** 'measured' uses a caliper reading where there is one; 'spec' always uses the published figure. */
export type LengthBasis = 'measured' | 'spec'

export interface TrainPart {
  uid: string
  kind: PartKind
  name: string
  specMm: number | null
  measuredMm: number | null
  /** Telescope side */
  front: Port
  /** Camera side */
  rear: Port
  evidence: Evidence
  publishedRangeMm?: readonly [number, number]
  /** The published length already contains a tilt plate */
  includesTiltPlate?: boolean
}

export interface Glass {
  uid: string
  name: string
  thicknessMm: number | null
  refractiveIndex: number
  /** uid of the part that holds the glass, or 'ahead' of the correcting optic */
  host: string
  enabled: boolean
  evidence: Evidence
}

export interface Corrector {
  name: string
  /** Published working distance, from the maker's datum to the sensor */
  nominalMm: number | null
  /** How far beyond the maker's datum the first part really seats, toward the camera */
  seatOffsetMm: number
  rear: Port
  /** Maker's stated tolerance, ± mm */
  toleranceMm: number | null
  evidence: Evidence
}

export interface OpticalTrain {
  corrector: Corrector
  parts: TrainPart[]
  glass: Glass[]
  method: GlassMethod
  basis: LengthBasis
}

export type JointResult = 'ok' | 'thread-mismatch' | 'gender-clash' | 'unverified'
export interface Joint {
  /** uid of the telescope-side part, or 'corrector' */
  fromUid: string
  toUid: string
  fromName: string
  toName: string
  rear: Port
  front: Port
  result: JointResult
}

export type FindingCode =
  | 'length-missing' | 'nominal-missing' | 'glass-thickness-missing' | 'glass-ahead' | 'thread-mismatch' | 'gender-clash'
  | 'thread-unverified' | 'tilt-double-count' | 'oag-behind-filter' | 'caliper-suspect' | 'published-range'
export interface Finding {
  code: FindingCode
  severity: 'stop' | 'warn' | 'note'
  /** Part or glass the finding is about */
  uid?: string
  text: string
}

export interface Discrepancy {
  uid: string
  name: string
  specMm: number
  measuredMm: number
  differenceMm: number
}

export interface RingStack {
  pieces: number[]
  totalMm: number
  /** Requested length minus stack length */
  residualMm: number
}

export type Correction =
  | { action: 'unknown' }
  | { action: 'none' }
  | { action: 'add'; amountMm: number; stack: RingStack }
  | { action: 'rebuild'; amountMm: number; spacersNowMm: number; spacersTargetMm: number; stack: RingStack }
  | { action: 'impossible'; amountMm: number; overrunMm: number }

export type TrainStatus = 'incomplete' | 'on-nominal' | 'in-bracket' | 'short' | 'long'

export interface GlassShift {
  uid: string
  name: string
  host: string
  shiftMm: number
}

export interface TrainAnalysis {
  nominalMm: number | null
  seatOffsetMm: number
  glassShifts: GlassShift[]
  glassShiftMm: number
  requiredMm: number | null
  assembledMm: number | null
  /** Sum of the lengths that are known, even when the train is incomplete */
  knownLengthMm: number
  deltaMm: number | null
  status: TrainStatus
  correction: Correction
  discrepancies: Discrepancy[]
  discrepancyTotalMm: number
  joints: Joint[]
  findings: Finding[]
  /** Whether the difference is inside the maker's stated tolerance; null when unstated or unknown */
  withinTolerance: boolean | null
  /** uids of parts whose length still needs confirming ('corrector' for the optic) */
  unverified: string[]
}

/** Round to a micron and never return -0. */
export function roundMm(x: number): number {
  return Math.round((x + Number.EPSILON) * 1000) / 1000 + 0
}

const known = (x: number | null): x is number => x !== null && Number.isFinite(x)

/** Outward shift of focus caused by a plane-parallel plate in a converging beam (paraxial). */
export function glassShift(thicknessMm: number, refractiveIndex: number, method: GlassMethod): number {
  if (!(thicknessMm > 0)) return 0
  if (method === 'third') return thicknessMm / 3
  if (!(refractiveIndex >= 1)) return 0
  return (thicknessMm * (refractiveIndex - 1)) / refractiveIndex
}

export function effectiveLength(part: Pick<TrainPart, 'specMm' | 'measuredMm'>, basis: LengthBasis): number | null {
  if (basis === 'measured' && known(part.measuredMm)) return part.measuredMm
  return known(part.specMm) ? part.specMm : null
}

export function checkJoint(rear: Port, front: Port): JointResult {
  if (rear.thread === null || front.thread === null) return 'unverified'
  if (rear.thread !== front.thread) return 'thread-mismatch'
  if (rear.thread === 'BOLT') return 'ok'
  if (rear.thread === 'OTHER' || rear.gender === null || front.gender === null) return 'unverified'
  return rear.gender === front.gender ? 'gender-clash' : 'ok'
}

export function describePort(p: Port): string {
  if (p.thread === null) return 'unknown thread'
  if (p.thread === 'BOLT') return 'bolted face'
  return `${p.thread === 'OTHER' ? 'other thread' : p.thread}${p.gender ? ` ${p.gender}` : ''}`
}

/** Fewest rings that reach the length, to the nearest 0.1 mm. Prefers large rings on ties. */
export function decomposeSpacing(lengthMm: number): RingStack {
  const target = Math.max(0, Math.round(lengthMm * 10 + 1e-9))
  const sizes = RING_SIZES_MM.map((s) => Math.round(s * 10))
  const best: number[] = [0]
  const pick: number[] = [0]
  for (let i = 1; i <= target; i++) {
    best[i] = Infinity
    for (const s of sizes) {
      if (s <= i && best[i - s] + 1 < best[i]) {
        best[i] = best[i - s] + 1
        pick[i] = s
      }
    }
  }
  const pieces: number[] = []
  for (let i = target; i > 0; i -= pick[i]) pieces.push(pick[i] / 10)
  pieces.sort((a, b) => b - a)
  return { pieces, totalMm: target / 10, residualMm: roundMm(lengthMm - target / 10) }
}

const SPACER_KINDS: readonly PartKind[] = ['spacer', 'shim']

function correctionFor(deltaMm: number | null, train: OpticalTrain): Correction {
  if (deltaMm === null) return { action: 'unknown' }
  const amountMm = roundMm(Math.abs(deltaMm))
  if (amountMm < 0.05) return { action: 'none' }
  if (deltaMm < 0) return { action: 'add', amountMm, stack: decomposeSpacing(amountMm) }
  const spacersNowMm = roundMm(
    train.parts.filter((p) => SPACER_KINDS.includes(p.kind)).reduce((sum, p) => sum + (effectiveLength(p, train.basis) ?? 0), 0),
  )
  const spacersTargetMm = roundMm(spacersNowMm - amountMm)
  if (spacersTargetMm < 0) return { action: 'impossible', amountMm, overrunMm: roundMm(-spacersTargetMm) }
  return { action: 'rebuild', amountMm, spacersNowMm, spacersTargetMm, stack: decomposeSpacing(spacersTargetMm) }
}

/** What it takes to make the train longer (+) or shorter (−) by an amount, with the spacers it has now. */
export const spacingChange = (train: OpticalTrain, changeMm: number): Correction => correctionFor(-changeMm, train)

function statusFor(deltaMm: number | null): TrainStatus {
  if (deltaMm === null) return 'incomplete'
  const d = Math.abs(deltaMm)
  if (d <= 0.1) return 'on-nominal'
  if (d <= 1) return 'in-bracket'
  return deltaMm > 0 ? 'long' : 'short'
}

function jointsOf(train: OpticalTrain): Joint[] {
  // Shims sit between shoulders and carry no thread, so the parts either side meet each other.
  const threaded = train.parts.filter((p) => p.kind !== 'shim')
  const joints: Joint[] = []
  let from = { uid: 'corrector', name: train.corrector.name, rear: train.corrector.rear }
  for (const p of threaded) {
    joints.push({ fromUid: from.uid, toUid: p.uid, fromName: from.name, toName: p.name, rear: from.rear, front: p.front, result: checkJoint(from.rear, p.front) })
    from = p
  }
  return joints
}

const mm = (x: number) => `${x.toFixed(2)} mm`

export function analyzeTrain(train: OpticalTrain): TrainAnalysis {
  const { corrector, parts, glass, method, basis } = train
  const findings: Finding[] = []

  // Reference side
  const active = glass.filter((g) => g.enabled)
  const inBeam = active.filter((g) => g.host !== 'ahead')
  const glassShifts = inBeam.map((g) => ({
    uid: g.uid, name: g.name, host: g.host, shiftMm: roundMm(glassShift(g.thicknessMm ?? 0, g.refractiveIndex, method)),
  }))
  const rawShift = inBeam.reduce((sum, g) => sum + glassShift(g.thicknessMm ?? 0, g.refractiveIndex, method), 0)
  const glassUnknown = inBeam.some((g) => !known(g.thicknessMm))
  const requiredMm = known(corrector.nominalMm) && !glassUnknown ? roundMm(corrector.nominalMm - corrector.seatOffsetMm + rawShift) : null

  // Assembled side
  const lengths = parts.map((p) => effectiveLength(p, basis))
  const knownLengthMm = roundMm(lengths.reduce<number>((sum, l) => sum + (l ?? 0), 0))
  const assembledMm = lengths.every(known) ? knownLengthMm : null
  const deltaMm = requiredMm !== null && assembledMm !== null ? roundMm(assembledMm - requiredMm) : null

  if (!known(corrector.nominalMm)) findings.push({ code: 'nominal-missing', severity: 'stop', uid: 'corrector', text: `${corrector.name} has no working distance. Enter the maker's figure.` })
  parts.forEach((p, i) => {
    if (lengths[i] === null) findings.push({ code: 'length-missing', severity: 'stop', uid: p.uid, text: `${p.name} has no confirmed length. Measure it or enter the maker's figure.` })
  })

  for (const g of active) {
    if (g.host === 'ahead') {
      findings.push({
        code: 'glass-ahead', severity: 'warn', uid: g.uid,
        text: `${g.name} sits ahead of the corrector, so it adds nothing to this spacing. It only moves the focuser position.`,
      })
    } else if (!known(g.thicknessMm)) {
      findings.push({ code: 'glass-thickness-missing', severity: 'stop', uid: g.uid, text: `${g.name} has no glass thickness, so its shift is unknown.` })
    }
  }

  const joints = jointsOf(train)
  for (const j of joints) {
    if (j.result === 'thread-mismatch') {
      findings.push({ code: 'thread-mismatch', severity: 'warn', uid: j.toUid, text: `${j.fromName} ends in ${describePort(j.rear)}, but ${j.toName} starts with ${describePort(j.front)}. Add an adapter and its length.` })
    } else if (j.result === 'gender-clash') {
      findings.push({ code: 'gender-clash', severity: 'warn', uid: j.toUid, text: `${j.fromName} and ${j.toName} are both ${describePort(j.rear)}. They cannot screw together without a gender changer.` })
    }
  }
  const openJoints = joints.filter((j) => j.result === 'unverified').length
  if (openJoints) {
    findings.push({ code: 'thread-unverified', severity: 'note', text: `${openJoints} of ${joints.length} thread connections cannot be checked because a thread or gender is missing.` })
  }

  const plate = parts.find((p) => p.kind === 'tilt')
  const camera = parts.find((p) => p.includesTiltPlate)
  if (plate && camera) {
    findings.push({ code: 'tilt-double-count', severity: 'warn', uid: plate.uid, text: `${camera.name} already includes its tilt plate. Remove ${plate.name} unless you fitted a second one.` })
  }

  const firstFilter = parts.findIndex((p) => inBeam.some((g) => g.host === p.uid))
  const oag = parts.findIndex((p) => p.kind === 'oag')
  if (firstFilter >= 0 && oag > firstFilter) {
    findings.push({ code: 'oag-behind-filter', severity: 'warn', uid: parts[oag].uid, text: `${parts[oag].name} picks off its guide star behind the filter. Narrowband glass will starve it of light.` })
  }

  const discrepancies: Discrepancy[] = []
  for (const p of parts) {
    if (known(p.measuredMm) && known(p.specMm)) {
      const differenceMm = roundMm(p.measuredMm - p.specMm)
      if (differenceMm !== 0) discrepancies.push({ uid: p.uid, name: p.name, specMm: p.specMm, measuredMm: p.measuredMm, differenceMm })
      if (Math.abs(differenceMm) >= CALIPER_SUSPECT_MM) {
        findings.push({ code: 'caliper-suspect', severity: 'warn', uid: p.uid, text: `${p.name} measures ${mm(Math.abs(differenceMm))} ${differenceMm > 0 ? 'over' : 'under'} its spec length. Check that the reading runs shoulder to shoulder, without the thread.` })
      }
    } else if (p.publishedRangeMm && !known(p.measuredMm)) {
      findings.push({ code: 'published-range', severity: 'note', uid: p.uid, text: `Published lengths for ${p.name} run from ${mm(p.publishedRangeMm[0])} to ${mm(p.publishedRangeMm[1])}. Measure yours.` })
    }
  }

  // A figure the user typed is theirs to vouch for. The flag marks weak catalog figures and gaps.
  const settled = (e: Evidence) => e === 'manufacturer' || e === 'user'
  const unverified = parts.filter((p) => !known(p.measuredMm) && (!settled(p.evidence) || !known(p.specMm))).map((p) => p.uid)
  if (!settled(corrector.evidence) || !known(corrector.nominalMm)) unverified.unshift('corrector')

  const rank = { stop: 0, warn: 1, note: 2 }
  findings.sort((a, b) => rank[a.severity] - rank[b.severity])

  return {
    nominalMm: corrector.nominalMm, seatOffsetMm: corrector.seatOffsetMm, glassShifts, glassShiftMm: roundMm(rawShift),
    requiredMm, assembledMm, knownLengthMm, deltaMm, status: statusFor(deltaMm), correction: correctionFor(deltaMm, train),
    discrepancies, discrepancyTotalMm: roundMm(discrepancies.reduce((s, d) => s + d.differenceMm, 0)), joints, findings, unverified,
    withinTolerance: deltaMm === null || corrector.toleranceMm === null ? null : Math.abs(deltaMm) <= corrector.toleranceMm,
  }
}

export interface BracketRow {
  offsetMm: number
  targetMm: number
  /** Length to add (+) or remove (−) from the train as it stands */
  changeMm: number | null
}

export function bracketMatrix(requiredMm: number, assembledMm: number | null): BracketRow[] {
  return BRACKET_OFFSETS.map((offsetMm) => {
    const targetMm = roundMm(requiredMm + offsetMm)
    return { offsetMm, targetMm, changeMm: assembledMm === null ? null : roundMm(targetMm - assembledMm) }
  })
}

/** Effect of replacing one filter holder with another of a different length. */
export function compareHolder(train: OpticalTrain, uid: string, alternativeMm: number | null): { changeMm: number | null; deltaMm: number | null } {
  const part = train.parts.find((p) => p.uid === uid)
  const now = part ? effectiveLength(part, train.basis) : null
  const { deltaMm } = analyzeTrain(train)
  if (now === null || alternativeMm === null) return { changeMm: null, deltaMm: null }
  const changeMm = roundMm(alternativeMm - now)
  return { changeMm, deltaMm: deltaMm === null ? null : roundMm(deltaMm + changeMm) }
}
