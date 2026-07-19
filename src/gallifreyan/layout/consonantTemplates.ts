import type { Place } from '../types'
import {
  Circle,
  Segment,
  Vec,
  clockToMath,
  dist,
  segmentCircleCrossings,
} from './geom'
import type { Rng } from './rng'
import type { VowelFrame } from './vowelFrame'

/** Where a line endpoint terminates (SPEC §4.2 line attributes). */
export type EndpointSpec =
  | 'outer' // endpoint on the outer circle
  | 'inner-near' // endpoint on the inner circle, approached from outside (no traversal)
  | 'inner-far' // endpoint on the inner circle after passing through it (one traversal)
  | 'chord' // both endpoints on the inner circle (I–I line)

export interface LineTemplate {
  a: EndpointSpec
  b: EndpointSpec
  /** whether the line must / must not cross the inner circle's boundary mid-segment */
  traverse: 'must' | 'must-not' | 'free'
}

export interface PlaceTemplate {
  lines: [LineTemplate, LineTemplate]
  intersection: 'ring' | 'inner'
}

const OO_RING: LineTemplate = { a: 'outer', b: 'outer', traverse: 'must-not' }
const OO_THROUGH: LineTemplate = { a: 'outer', b: 'outer', traverse: 'must' }
const OI_NEAR: LineTemplate = { a: 'outer', b: 'inner-near', traverse: 'must-not' }
const OI_FAR: LineTemplate = { a: 'outer', b: 'inner-far', traverse: 'must' }
const II_CHORD: LineTemplate = { a: 'chord', b: 'chord', traverse: 'free' }

/** SPEC §4.2 — the eleven places of articulation. */
export const PLACE_TEMPLATES: Record<Place, PlaceTemplate> = {
  bilabial: { lines: [OO_RING, OO_RING], intersection: 'ring' },
  labiodental: { lines: [OO_RING, OI_NEAR], intersection: 'ring' },
  dental: { lines: [OI_NEAR, OI_NEAR], intersection: 'ring' },
  alveolar: { lines: [OO_RING, OI_FAR], intersection: 'ring' },
  postalveolar: { lines: [OI_FAR, OI_FAR], intersection: 'ring' },
  retroflex: { lines: [OO_THROUGH, OO_THROUGH], intersection: 'ring' },
  palatal: { lines: [OO_THROUGH, OO_THROUGH], intersection: 'inner' },
  velar: { lines: [OO_THROUGH, II_CHORD], intersection: 'inner' },
  uvular: { lines: [OI_FAR, OI_FAR], intersection: 'inner' },
  pharyngeal: { lines: [OI_FAR, II_CHORD], intersection: 'inner' },
  glottal: { lines: [II_CHORD, II_CHORD], intersection: 'inner' },
}

export interface ConsonantGeometry {
  lines: [Segment, Segment]
  intersection: Vec
  /**
   * Index (0 or 1) of a line reused from another consonant (SPEC §4.1 line
   * sharing), or null when both lines are this consonant's own. Displaced
   * manner marks and voiceless dots must go on the unshared line.
   */
  sharedIndex: 0 | 1 | null
}

export function templatesEqual(a: LineTemplate, b: LineTemplate): boolean {
  return a.a === b.a && a.b === b.b && a.traverse === b.traverse
}

export class LayoutError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LayoutError'
  }
}

const MARGIN = 5

/** Signed params t where the infinite line P + t·u crosses a circle, ascending. */
function lineCircleHits(P: Vec, u: Vec, c: Circle): number[] {
  const fx = P.x - c.cx
  const fy = P.y - c.cy
  const B = 2 * (fx * u.x + fy * u.y)
  const C = fx * fx + fy * fy - c.r * c.r
  const disc = B * B - 4 * C
  if (disc <= 0) return []
  const sq = Math.sqrt(disc)
  return [(-B - sq) / 2, (-B + sq) / 2]
}

function perpDistance(P: Vec, u: Vec, c: Circle): number {
  return Math.abs((c.cx - P.x) * u.y - (c.cy - P.y) * u.x)
}

/**
 * Build one line through `P` with direction angle `phi`, trimmed per the
 * template. Returns null when the direction cannot satisfy the template.
 */
/** Expected mid-segment inner-boundary crossings per template. */
function expectedCrossings(template: LineTemplate): number {
  if (template.a === 'chord') return 0
  if (template.traverse === 'must') return template.b === 'inner-far' ? 1 : 2
  return 0
}

/**
 * Postcondition check — on back-vowel frames the inner disc pokes outside the
 * outer circle, so a chord can cross the inner boundary in the poking region
 * or land an endpoint outside the syllable. Reject those draws.
 */
function acceptLine(template: LineTemplate, s: Segment, frame: VowelFrame): boolean {
  const crossings = segmentCircleCrossings(s, frame.inner)
  if (crossings !== expectedCrossings(template)) return false
  const oc = { x: frame.outer.cx, y: frame.outer.cy }
  for (const [spec, p] of [
    [template.a, { x: s.x1, y: s.y1 }],
    [template.b, { x: s.x2, y: s.y2 }],
  ] as const) {
    if (spec !== 'outer' && dist(p, oc) > frame.outer.r - 1) return false
  }
  return true
}

function buildLine(
  template: LineTemplate,
  P: Vec,
  phi: number,
  frame: VowelFrame,
): Segment | null {
  const u = { x: Math.cos(phi), y: Math.sin(phi) }
  const outerHits = lineCircleHits(P, u, frame.outer)
  const innerHits = lineCircleHits(P, u, frame.inner)
  if (outerHits.length < 2) return null
  const [oLo, oHi] = outerHits

  const point = (t: number): Vec => ({ x: P.x + t * u.x, y: P.y + t * u.y })

  if (template.a === 'chord') {
    // I–I: both endpoints on the inner circle; P must lie between them.
    if (innerHits.length < 2) return null
    const [iLo, iHi] = innerHits
    if (iLo > -1 || iHi < 1) return null // degenerate: P not strictly inside the chord
    const a = point(iLo)
    const b = point(iHi)
    // Chord must stay inside the outer circle (back vowels poke outside).
    const oc = { x: frame.outer.cx, y: frame.outer.cy }
    if (dist(a, oc) > frame.outer.r - MARGIN || dist(b, oc) > frame.outer.r - MARGIN) {
      return null
    }
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y }
  }

  if (template.traverse === 'must-not' && template.b === 'outer') {
    // O–O staying in the ring: the whole chord must clear the inner circle.
    if (perpDistance(P, u, frame.inner) < frame.inner.r + MARGIN) return null
    const a = point(oLo)
    const b = point(oHi)
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y }
  }

  if (template.traverse === 'must' && template.b === 'outer') {
    // O–O traversing: full chord, must cross the inner circle.
    if (perpDistance(P, u, frame.inner) > frame.inner.r - MARGIN) return null
    return { x1: point(oLo).x, y1: point(oLo).y, x2: point(oHi).x, y2: point(oHi).y }
  }

  // O–I variants: outer endpoint on one side, inner endpoint on the other.
  if (innerHits.length < 2) return null
  const [iLo, iHi] = innerHits

  if (template.b === 'inner-near') {
    // P must be outside the disc with both inner hits on one side of P.
    if (iLo * iHi < 0) return null
    const sign = iLo > 0 ? 1 : -1
    const near = sign > 0 ? iLo : iHi
    const outerT = sign > 0 ? oLo : oHi
    if (Math.abs(near) < MARGIN) return null
    const a = point(outerT)
    const b = point(near)
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y }
  }

  // inner-far: outer endpoint on one side, inner endpoint beyond the disc's
  // far boundary on the other side (exactly one mid-segment crossing).
  {
    let outerT: number
    let farT: number
    if (iLo * iHi < 0) {
      // P inside the disc (uvular/pharyngeal): outer endpoint exits through
      // one crossing; choose orientation so segment = [outer, farInner].
      outerT = oLo
      farT = iHi
    } else {
      const sign = iLo > 0 ? 1 : -1
      outerT = sign > 0 ? oLo : oHi
      farT = sign > 0 ? iHi : iLo
    }
    if (Math.abs(farT) < MARGIN) return null
    const a = point(outerT)
    const b = point(farT)
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y }
  }
}

/**
 * Radius options along the ray at clock angle `clock` for the intersection
 * point, respecting the required region. Returns null if infeasible.
 */
export function pickIntersectionPoint(
  place: Place,
  clock: number,
  frame: VowelFrame,
  rng: Rng,
  /**
   * Preferred position within the feasible radius interval (0 = innermost,
   * 1 = outermost). Varying this across attempts lets neighboring ring chords
   * nest at different depths instead of interleaving (and crossing).
   */
  radiusBias?: number,
): Vec | null {
  const fraction = (lo: number, hi: number): number => {
    const t = radiusBias === undefined ? 0.2 + rng() * 0.6 : radiusBias + (rng() - 0.5) * 0.15
    return lo + (hi - lo) * Math.min(0.95, Math.max(0.05, t))
  }
  const math = clockToMath(clock)
  const u = { x: Math.cos(math), y: Math.sin(math) }
  const O = { x: frame.outer.cx, y: frame.outer.cy }
  const hits = lineCircleHits(O, u, frame.inner).filter((t) => t > 0)
  const region = PLACE_TEMPLATES[place].intersection

  const point = (t: number): Vec => ({ x: O.x + t * u.x, y: O.y + t * u.y })

  if (region === 'inner') {
    let lo: number
    let hi: number
    if (hits.length < 2) {
      // When the disc contains the outer center there is one positive hit —
      // the interval starts at 0. Otherwise the ray misses the disc entirely.
      if (hits.length !== 1) return null
      lo = MARGIN
      hi = Math.min(hits[0], frame.outer.r) - MARGIN
    } else {
      lo = hits[0] + MARGIN
      hi = Math.min(hits[1], frame.outer.r) - MARGIN
    }
    if (hi <= lo) return null
    const P = point(fraction(lo, hi))
    // Along-ray margins don't guarantee radial depth on near-tangent rays.
    if (dist(P, { x: frame.inner.cx, y: frame.inner.cy }) > frame.inner.r - MARGIN) return null
    return P
  }

  // ring: radius intervals outside the inner disc, within [0.2R, 0.86R]
  const min = frame.outer.r * 0.2
  const max = frame.outer.r * 0.86
  let intervals: Array<[number, number]>
  if (hits.length < 2) {
    intervals = [[min, max]]
  } else {
    intervals = [
      [min, Math.min(hits[0] - MARGIN, max)],
      [Math.max(hits[1] + MARGIN, min), max],
    ]
  }
  const usable = intervals.filter(([lo, hi]) => hi - lo > 8)
  if (usable.length === 0) return null
  // Prefer the widest interval (deterministic), jitter within it.
  usable.sort((a, b) => b[1] - b[0] - (a[1] - a[0]))
  const [lo, hi] = usable[0]
  const P = point(fraction(lo, hi))
  // Radial guard: near-tangent rays can leave the point barely outside.
  if (dist(P, { x: frame.inner.cx, y: frame.inner.cy }) < frame.inner.r + MARGIN * 0.6) return null
  return P
}

/**
 * Build a consonant's two lines with the intersection at `P` (SPEC §4).
 * Directions are seeded; retries handle infeasible draws.
 */
export function buildConsonantAt(
  place: Place,
  P: Vec,
  frame: VowelFrame,
  rng: Rng,
): ConsonantGeometry | null {
  const template = PLACE_TEMPLATES[place]
  for (let attempt = 0; attempt < 40; attempt++) {
    const phi1 = samplePhi(template.lines[0], P, frame, rng)
    const phi2 = samplePhi(template.lines[1], P, frame, rng)
    if (phi1 === null || phi2 === null) return null
    // Lines must cross at a readable angle, not near-parallel.
    const delta = Math.abs((((phi1 - phi2) % Math.PI) + Math.PI) % Math.PI)
    const between = Math.min(delta, Math.PI - delta)
    if (between < Math.PI / 8) continue
    const line1 = buildLine(template.lines[0], P, phi1, frame)
    if (!line1 || !acceptLine(template.lines[0], line1, frame)) continue
    const line2 = buildLine(template.lines[1], P, phi2, frame)
    if (!line2 || !acceptLine(template.lines[1], line2, frame)) continue
    return { lines: [line1, line2], intersection: P, sharedIndex: null }
  }
  return null
}

/**
 * Build a consonant with line 0 at a FIXED direction through `P` (used for
 * deliberately oriented "rail" chords); line 1 is sampled as usual.
 */
export function buildConsonantWithFixedLine(
  template: PlaceTemplate,
  P: Vec,
  phi0: number,
  frame: VowelFrame,
  rng: Rng,
): ConsonantGeometry | null {
  const line1 = buildLine(template.lines[0], P, phi0, frame)
  if (!line1 || !acceptLine(template.lines[0], line1, frame)) return null
  for (let attempt = 0; attempt < 24; attempt++) {
    const phi2 = samplePhi(template.lines[1], P, frame, rng)
    if (phi2 === null) return null
    const delta = Math.abs((((phi0 - phi2) % Math.PI) + Math.PI) % Math.PI)
    const between = Math.min(delta, Math.PI - delta)
    if (between < Math.PI / 8) continue
    const line2 = buildLine(template.lines[1], P, phi2, frame)
    if (!line2 || !acceptLine(template.lines[1], line2, frame)) continue
    return { lines: [line1, line2], intersection: P, sharedIndex: null }
  }
  return null
}

/**
 * Build ONE line of the pair through a fixed point `P` (used when the other
 * line is shared with a previous consonant).
 */
export function buildSingleLineAt(
  template: LineTemplate,
  P: Vec,
  frame: VowelFrame,
  rng: Rng,
): Segment | null {
  for (let attempt = 0; attempt < 24; attempt++) {
    const phi = samplePhi(template, P, frame, rng)
    if (phi === null) return null
    const line = buildLine(template, P, phi, frame)
    if (line && acceptLine(template, line, frame)) return line
  }
  return null
}

/**
 * Sample a line direction compatible with the template's traversal need:
 * lines that must reach/cross the inner circle aim at it, lines that must
 * stay in the ring aim away from it.
 */
function samplePhi(
  template: LineTemplate,
  P: Vec,
  frame: VowelFrame,
  rng: Rng,
): number | null {
  const C = { x: frame.inner.cx, y: frame.inner.cy }
  const d = dist(P, C)
  const r = frame.inner.r
  const toCenter = Math.atan2(C.y - P.y, C.x - P.x)

  if (template.traverse === 'must-not' && template.b === 'outer') {
    // Need perpendicular distance ≥ r + margin: sin θ ≥ (r + M) / d.
    const ratio = (r + MARGIN) / d
    if (ratio >= 1) return null
    const thetaMin = Math.asin(ratio)
    // Bias toward θ ≈ π/2 (chord ⊥ the center direction): shallow, local
    // chords near the rim, which minimizes crossings with other consonants.
    const halfRange = (Math.PI / 2 - thetaMin) * (0.35 + rng() * 0.45)
    const theta = Math.PI / 2 + (rng() < 0.5 ? -halfRange : halfRange)
    return toCenter + theta
  }

  // Every other template needs the line to reach into the inner disc — and on
  // back frames only through the lens (disc ∩ outer circle). Aim through an
  // interior point of that lens, biased toward the side of the disc facing P:
  // neighboring consonants then reach the disc as a near-radial fan, which
  // avoids crossings between their lines (SPEC §4.1).
  const oc = { x: frame.outer.cx, y: frame.outer.cy }
  const facing = Math.atan2(P.y - C.y, P.x - C.x)
  for (let i = 0; i < 16; i++) {
    const spread = i < 10 ? 0.7 : Math.PI // widen if the facing side won't work
    const a = facing + (rng() - 0.5) * 2 * spread
    const rr = Math.sqrt(rng()) * (r - MARGIN)
    const L = { x: C.x + rr * Math.cos(a), y: C.y + rr * Math.sin(a) }
    if (dist(L, oc) > frame.outer.r - MARGIN * 2) continue
    if (dist(L, P) < 2) continue
    return Math.atan2(L.y - P.y, L.x - P.x)
  }
  return null
}
