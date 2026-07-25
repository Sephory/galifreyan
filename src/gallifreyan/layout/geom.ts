export interface Vec {
  x: number
  y: number
}

export interface Circle {
  cx: number
  cy: number
  r: number
}

export interface Segment {
  x1: number
  y1: number
  x2: number
  y2: number
}

export function vec(x: number, y: number): Vec {
  return { x, y }
}

/** Point on a circle at `angle` (radians, 0 = +x, y grows downward). */
export function pointOnCircle(c: Circle, angle: number): Vec {
  return { x: c.cx + c.r * Math.cos(angle), y: c.cy + c.r * Math.sin(angle) }
}

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** Angle of point `p` as seen from the center of `c`. */
export function angleFrom(c: Circle, p: Vec): number {
  return Math.atan2(p.y - c.cy, p.x - c.cx)
}

/**
 * Clock angle in radians: 0 at 12 o'clock, increasing clockwise, in [0, 2π).
 * (SVG y grows downward, so clockwise on screen matches increasing math angle.)
 */
export function clockAngle(c: Circle, p: Vec): number {
  const a = Math.atan2(p.x - c.cx, -(p.y - c.cy)) // 0 at up, clockwise positive
  return (a + 2 * Math.PI) % (2 * Math.PI)
}

/** Convert a clock angle (0 = 12 o'clock, clockwise) to a math angle. */
export function clockToMath(clock: number): number {
  return clock - Math.PI / 2
}

/** Intersection of two segments (as infinite-line solve constrained to both spans). */
export function segmentIntersection(a: Segment, b: Segment): Vec | null {
  const d1x = a.x2 - a.x1
  const d1y = a.y2 - a.y1
  const d2x = b.x2 - b.x1
  const d2y = b.y2 - b.y1
  const denom = d1x * d2y - d1y * d2x
  if (Math.abs(denom) < 1e-9) return null
  const t = ((b.x1 - a.x1) * d2y - (b.y1 - a.y1) * d2x) / denom
  const u = ((b.x1 - a.x1) * d1y - (b.y1 - a.y1) * d1x) / denom
  if (t < 0 || t > 1 || u < 0 || u > 1) return null
  return { x: a.x1 + t * d1x, y: a.y1 + t * d1y }
}

/** Number of times a segment crosses a circle's boundary (0, 1, or 2). */
export function segmentCircleCrossings(s: Segment, c: Circle): number {
  const dx = s.x2 - s.x1
  const dy = s.y2 - s.y1
  const fx = s.x1 - c.cx
  const fy = s.y1 - c.cy
  const A = dx * dx + dy * dy
  const B = 2 * (fx * dx + fy * dy)
  const C = fx * fx + fy * fy - c.r * c.r
  const disc = B * B - 4 * A * C
  if (disc <= 0 || A < 1e-12) return 0
  const sq = Math.sqrt(disc)
  let n = 0
  for (const t of [(-B - sq) / (2 * A), (-B + sq) / (2 * A)]) {
    if (t > 1e-9 && t < 1 - 1e-9) n++
  }
  return n
}

/** Minimum distance from segment to a point. */
export function segmentPointDistance(s: Segment, p: Vec): number {
  const dx = s.x2 - s.x1
  const dy = s.y2 - s.y1
  const len2 = dx * dx + dy * dy
  if (len2 < 1e-12) return dist({ x: s.x1, y: s.y1 }, p)
  let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2
  t = Math.max(0, Math.min(1, t))
  return dist({ x: s.x1 + t * dx, y: s.y1 + t * dy }, p)
}

export function isInside(c: Circle, p: Vec, tolerance = 0): boolean {
  return dist({ x: c.cx, y: c.cy }, p) < c.r - tolerance
}

/** Minimum distance between two segments (0 when they intersect). */
export function segmentSegmentDistance(a: Segment, b: Segment): number {
  if (segmentIntersection(a, b)) return 0
  return Math.min(
    segmentPointDistance(a, { x: b.x1, y: b.y1 }),
    segmentPointDistance(a, { x: b.x2, y: b.y2 }),
    segmentPointDistance(b, { x: a.x1, y: a.y1 }),
    segmentPointDistance(b, { x: a.x2, y: a.y2 }),
  )
}

/** Minimum distance from a segment to a disc (0 when the segment enters it). */
export function segmentDiscDistance(s: Segment, c: Circle): number {
  return Math.max(0, segmentPointDistance(s, { x: c.cx, y: c.cy }) - c.r)
}

/** Shrink a segment by `margin` at both ends; null if it would vanish. */
export function trimSegment(s: Segment, margin: number): Segment | null {
  const dx = s.x2 - s.x1
  const dy = s.y2 - s.y1
  const len = Math.hypot(dx, dy)
  if (len <= 2 * margin) return null
  const ux = dx / len
  const uy = dy / len
  return {
    x1: s.x1 + ux * margin,
    y1: s.y1 + uy * margin,
    x2: s.x2 - ux * margin,
    y2: s.y2 - uy * margin,
  }
}
