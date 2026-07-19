import type { Vowel } from '../types'
import { Circle, dist, pointOnCircle } from './geom'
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
function innerDistance(vowel: Vowel): number {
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
  vowel: Vowel,
  cx: number,
  cy: number,
  rng: Rng,
): VowelFrame {
  const outer: Circle = { cx, cy, r: OUTER_R }
  const spec = heightSpec(vowel)

  // Inner circle direction: seeded, biased toward the lower half like the
  // reference renderings (math angle ~ +90° is straight down). Kept within
  // ±45° of straight down so the inner circle stays clear of the chain
  // overlap zones on the left and right.
  const dir = Math.PI / 2 + (rng() - 0.5) * (Math.PI / 2)
  const d = innerDistance(vowel)
  const inner: Circle = {
    cx: cx + d * Math.cos(dir),
    cy: cy + d * Math.sin(dir),
    r: INNER_R,
  }

  const scene = emptyScene()

  if (spec.outerFilled) {
    // "Outer filled" fills the outer circle EXCEPT the inner circle's
    // interior (the chart's donut/cutout/crescent looks) — outer and inner
    // are never both filled.
    scene.fills.push({
      kind: 'disc',
      cx,
      cy,
      r: OUTER_R,
      holes: [{ cx: inner.cx, cy: inner.cy, r: inner.r }],
    })
  } else {
    scene.strokes.push({ kind: 'circle', cx, cy, r: OUTER_R, negative: true })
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
      ...(pokes ? { clipTo: { cx, cy, r: OUTER_R } } : {}),
    })
  } else if (spec.outerFilled) {
    // The hole in the outer fill already draws the inner boundary.
  } else if (pokes) {
    scene.strokes.push({ ...visibleInnerArc(outer, inner), negative: true })
  } else {
    scene.strokes.push({ kind: 'circle', cx: inner.cx, cy: inner.cy, r: inner.r, negative: true })
  }

  let third: Circle | undefined
  if (spec.third !== 'none') {
    third = placeThirdCircle(outer, inner, rng)
    if (spec.third === 'open') {
      scene.strokes.push({ kind: 'circle', cx: third.cx, cy: third.cy, r: third.r, negative: true })
    } else {
      scene.marks.push({ kind: 'dot', cx: third.cx, cy: third.cy, r: third.r })
    }
  }

  if (vowel.rounded) {
    addRoundingDots(scene, outer, inner, rng)
  }

  return { outer, inner, third, scene }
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

/**
 * Third circle straddles the inner circle's edge (center on the boundary) and
 * must stay fully inside the outer circle.
 */
function placeThirdCircle(outer: Circle, inner: Circle, rng: Rng): Circle {
  const outerCenter = { x: outer.cx, y: outer.cy }
  for (let attempt = 0; attempt < 20; attempt++) {
    const angle = rng() * Math.PI * 2
    const p = pointOnCircle(inner, angle)
    if (dist(p, outerCenter) + THIRD_R <= outer.r - 4) {
      return { cx: p.x, cy: p.y, r: THIRD_R }
    }
  }
  // Fallback: the boundary point nearest the outer center is always safe.
  const toCenter = Math.atan2(outer.cy - inner.cy, outer.cx - inner.cx)
  const p = pointOnCircle(inner, toCenter)
  return { cx: p.x, cy: p.y, r: THIRD_R }
}

/** SPEC §5.4 — three dots along the inner circle's edge. */
function addRoundingDots(scene: Scene, outer: Circle, inner: Circle, rng: Rng): void {
  const outerCenter = { x: outer.cx, y: outer.cy }
  const step = 0.16 // radians between dots along the inner boundary
  let base: number | null = null
  for (let attempt = 0; attempt < 20; attempt++) {
    const angle = rng() * Math.PI * 2
    const ok = [-step, 0, step].every((offset) => {
      const p = pointOnCircle(inner, angle + offset)
      return dist(p, outerCenter) < outer.r - SMALL_DOT_R - 3
    })
    if (ok) {
      base = angle
      break
    }
  }
  if (base === null) {
    // Nearest-to-center arc is always inside.
    base = Math.atan2(outer.cy - inner.cy, outer.cx - inner.cx)
  }
  for (const offset of [-step, 0, step]) {
    const p = pointOnCircle(inner, base + offset)
    scene.marks.push({ kind: 'dot', cx: p.x, cy: p.y, r: SMALL_DOT_R })
  }
}
