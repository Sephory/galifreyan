import type { Vowel } from '../types'
import { MARK_CLEARANCE, discClearance } from './clearance'
import { Circle, Segment, dist, pointOnCircle, segmentPointDistance } from './geom'
import { LayoutError } from './consonantTemplates'
import type { Rng } from './rng'
import { Scene, emptyScene } from './sceneTypes'

/** Outer radius of every syllable circle, in scene units. */
export const OUTER_R = 100
/** Inner circle radius. */
export const INNER_R = 42
/** Third-circle (height mark) radius. */
export const THIRD_R = 15
/** Rounding / voiceless dot radius. */
export const SMALL_DOT_R = 3

export interface VowelFrame {
  outer: Circle
  inner: Circle
  third?: Circle
  scene: Scene
}

/** SPEC §5.2 — inner-circle center distance from outer center per backness. */
function innerDistance(vowel: Vowel | null): number {
  // An empty syllable (no vowel) has no backness; seat its inner circle
  // central-style, giving consonant intersections the most room.
  if (vowel === null) return (OUTER_R - INNER_R) * 0.5
  switch (vowel.backness) {
    case 'front':
      return OUTER_R - INNER_R // internally tangent
    case 'central':
      return (OUTER_R - INNER_R) * 0.5 // safely contained
    case 'back':
      return OUTER_R - INNER_R * 0.4 // intersects the outer boundary
  }
}

/** SPEC §5.3 — fill states and third-circle presence per height row. */
function heightSpec(vowel: Vowel): {
  outerFilled: boolean
  innerFilled: boolean
  third: 'none' | 'open' | 'filled'
} {
  switch (vowel.height) {
    case 'close':
      return { outerFilled: true, innerFilled: false, third: 'none' }
    case 'nearClose':
      return { outerFilled: true, innerFilled: false, third: 'open' }
    case 'closeMid':
      return { outerFilled: false, innerFilled: false, third: 'open' }
    case 'mid':
      return { outerFilled: false, innerFilled: false, third: 'none' }
    case 'openMid':
      return { outerFilled: false, innerFilled: false, third: 'filled' }
    case 'nearOpen':
      return { outerFilled: false, innerFilled: true, third: 'open' }
    case 'open':
      return { outerFilled: false, innerFilled: true, third: 'none' }
  }
}

/**
 * Build the two-circle syllable frame that *is* the vowel glyph (SPEC §1, §5),
 * centered on (cx, cy).
 */
export function buildVowelFrame(
  vowel: Vowel | null,
  cx: number,
  cy: number,
  rng: Rng,
  dirOverride?: number,
): VowelFrame {
  const outer: Circle = { cx, cy, r: OUTER_R }

  // Inner circle direction: seeded, uniform over the full circle — backness
  // only constrains the center *distance* (SPEC §5.2), not the direction.
  // Callers with inner-place consonants pass a direction (math angle) so the
  // disc lands where those intersections must read.
  const dir = dirOverride ?? rng() * Math.PI * 2
  const d = innerDistance(vowel)
  const inner: Circle = {
    cx: cx + d * Math.cos(dir),
    cy: cy + d * Math.sin(dir),
    r: INNER_R,
  }

  const scene = emptyScene()

  if (vowel === null) {
    // Empty (vowel-less) syllable (SPEC §3): a solid disc — "both circles
    // filled". The inner circle is drawn as a NEGATIVE (white) ring so it
    // stays identifiable against the fill, since a black-on-black boundary
    // would vanish. Its interior is filled by the same disc, so no separate
    // inner fill is needed.
    scene.fills.push({ kind: 'disc', cx, cy, r: OUTER_R, tag: 'outer' })
    scene.strokes.push({
      kind: 'circle',
      cx: inner.cx,
      cy: inner.cy,
      r: inner.r,
      negative: true,
      tag: 'inner',
    })
    return { outer, inner, scene }
  }

  const spec = heightSpec(vowel)

  if (spec.outerFilled) {
    // "Outer filled" fills the outer circle EXCEPT the inner circle's
    // interior (the chart's donut/cutout/crescent looks) — outer and inner
    // are never both filled.
    scene.fills.push({
      kind: 'disc',
      cx,
      cy,
      r: OUTER_R,
      // The hole IS the inner circle's boundary when the outer is filled
      // (SPEC §5.3) — tagged so a lesson can accent it like any other inner.
      holes: [{ cx: inner.cx, cy: inner.cy, r: inner.r, tag: 'inner' }],
      tag: 'outer',
    })
  } else {
    scene.strokes.push({ kind: 'circle', cx, cy, r: OUTER_R, negative: true, tag: 'outer' })
  }

  // A back vowel's inner circle intersects the outer boundary; it is BOUNDED
  // by the outer circle (SPEC §5.2) — a partial arc / clipped fill, never
  // extending outside.
  const pokes = d + inner.r > OUTER_R + 0.5
  if (spec.innerFilled) {
    scene.fills.push({
      kind: 'disc',
      cx: inner.cx,
      cy: inner.cy,
      r: inner.r,
      ...(pokes ? { clipTo: { cx, cy, r: OUTER_R, tag: 'outer' as const } } : {}),
      tag: 'inner',
    })
  } else if (spec.outerFilled) {
    // The hole in the outer fill already draws the inner boundary.
  } else if (pokes) {
    scene.strokes.push({ ...visibleInnerArc(outer, inner), negative: true, tag: 'inner' })
  } else {
    scene.strokes.push({
      kind: 'circle',
      cx: inner.cx,
      cy: inner.cy,
      r: inner.r,
      negative: true,
      tag: 'inner',
    })
  }

  // The third circle and rounding dots are placed AFTER consonant lines via
  // addFrameMarks — they are movable marks on the inner boundary, so they
  // dodge the lines rather than the lines dodging them.
  return { outer, inner, scene }
}

/**
 * The arc of the inner circle lying inside the outer circle (for back vowels
 * whose inner circle crosses the outer boundary).
 */
function visibleInnerArc(
  outer: Circle,
  inner: Circle,
): { kind: 'arc'; cx: number; cy: number; r: number; startAngle: number; endAngle: number } {
  const d = dist({ x: outer.cx, y: outer.cy }, { x: inner.cx, y: inner.cy })
  const toOuter = Math.atan2(outer.cy - inner.cy, outer.cx - inner.cx)
  const cos = (d * d + inner.r * inner.r - outer.r * outer.r) / (2 * d * inner.r)
  const alpha = Math.acos(Math.max(-1, Math.min(1, cos)))
  return {
    kind: 'arc',
    cx: inner.cx,
    cy: inner.cy,
    r: inner.r,
    startAngle: toOuter - alpha,
    endAngle: toOuter + alpha,
  }
}

/** Shortest angular distance between two angles (radians). */
function angularDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % (2 * Math.PI)
  return Math.min(d, 2 * Math.PI - d)
}

const FRAME_MARK_GRID = 48
/** A frame mark below MARK_CLEARANCE but above this still renders. */
const FRAME_SOFT_FLOOR = 1

export interface FrameMarkOptions {
  /** accept the least-bad spot instead of throwing */
  lenient?: boolean
  /** keep clear of the start-indicator zone (SPEC §3) */
  tickZone?: Segment
  /** reserved discs (e.g. at-intersection manner marks not yet drawn) */
  reserved?: Circle[]
}

/**
 * Place the vowel's remaining marks — the third circle (SPEC §5.3) and
 * rounding dots (§5.4) — on the inner boundary, AFTER consonant lines are in
 * the scene. Both are position-free along the boundary, so they dodge lines
 * and each other via clearance scoring; an impossible fit throws LayoutError
 * to restart the syllable. Exactly one rng draw per mark kind, always.
 */
export function addFrameMarks(
  vowel: Vowel | null,
  frame: VowelFrame,
  scene: Scene,
  rng: Rng,
  opts: FrameMarkOptions = {},
): void {
  // An empty syllable carries no vowel marks (no third circle, no rounding).
  if (vowel === null) return
  const spec = heightSpec(vowel)
  if (spec.third !== 'none') {
    const p = placeOnInnerBoundary(frame, scene, THIRD_R, 4, [0], rng, opts, 'third circle')
    const third: Circle = { cx: p.x, cy: p.y, r: THIRD_R }
    frame.third = third
    if (spec.third === 'open') {
      scene.strokes.push({
        kind: 'circle',
        cx: third.cx,
        cy: third.cy,
        r: third.r,
        negative: true,
        tag: 'third',
      })
    } else {
      scene.marks.push({ kind: 'dot', cx: third.cx, cy: third.cy, r: third.r, tag: 'third' })
    }
  }
  if (vowel.rounded) {
    const step = 0.16 // radians between dots along the inner boundary
    const base = placeOnInnerBoundary(
      frame,
      scene,
      SMALL_DOT_R,
      3,
      [-step, 0, step],
      rng,
      opts,
      'rounding dots',
    )
    const baseAngle = Math.atan2(base.y - frame.inner.cy, base.x - frame.inner.cx)
    for (const offset of [-step, 0, step]) {
      const p = pointOnCircle(frame.inner, baseAngle + offset)
      scene.marks.push({ kind: 'dot', cx: p.x, cy: p.y, r: SMALL_DOT_R, tag: 'rounding' })
    }
  }
}

/**
 * Scan the inner boundary for a base angle where circles of radius `r` at
 * `offsets` (radians relative to the base) clear the scene; returns the base
 * point. The inner (straddled by design) and outer (handled by the explicit
 * containment margin) circle paths are exempt from clearance.
 */
function placeOnInnerBoundary(
  frame: VowelFrame,
  scene: Scene,
  r: number,
  containMargin: number,
  offsets: number[],
  rng: Rng,
  opts: FrameMarkOptions,
  label: string,
): { x: number; y: number } {
  const { outer, inner } = frame
  const outerCenter = { x: outer.cx, y: outer.cy }
  const pref = rng() * Math.PI * 2
  const ignore = { discs: [inner, outer] }
  let best: { angle: number; score: number } | null = null
  let chosen: { angle: number; offPref: number } | null = null
  for (let k = 0; k < FRAME_MARK_GRID; k++) {
    const angle = (k * 2 * Math.PI) / FRAME_MARK_GRID
    let contained = true
    let clearance = Infinity
    for (const offset of offsets) {
      const p = pointOnCircle(inner, angle + offset)
      if (dist(p, outerCenter) + r > outer.r - containMargin) {
        contained = false
        break
      }
      if (opts.tickZone && segmentPointDistance(opts.tickZone, p) - r < 6) {
        contained = false
        break
      }
      const shape = { cx: p.x, cy: p.y, r }
      clearance = Math.min(clearance, discClearance(scene, shape, ignore))
      for (const c of opts.reserved ?? []) {
        clearance = Math.min(clearance, dist(p, { x: c.cx, y: c.cy }) - c.r - r)
      }
    }
    if (!contained) continue
    if (best === null || clearance > best.score) best = { angle, score: clearance }
    if (clearance < MARK_CLEARANCE) continue
    const offPref = angularDistance(angle, pref)
    if (chosen === null || offPref < chosen.offPref) chosen = { angle, offPref }
  }
  const angle =
    chosen?.angle ??
    (best && (opts.lenient || best.score >= FRAME_SOFT_FLOOR) ? best.angle : null)
  if (angle === null) throw new LayoutError(`No clear position for the ${label}`)
  return pointOnCircle(inner, angle)
}
