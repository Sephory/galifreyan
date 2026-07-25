/**
 * Clearance scoring between layout elements. SPEC §6 makes overlap *lossless*
 * (occlusion windows), but unrelated ink sitting on top of other ink is still
 * hard to read — these utilities keep marks and lines visually separated.
 */
import {
  Circle,
  Segment,
  dist,
  segmentIntersection,
  segmentPointDistance,
  segmentSegmentDistance,
  trimSegment,
} from './geom'
import type { Scene } from './sceneTypes'

/** Minimum gap between a mark's boundary and unrelated ink. */
export const MARK_CLEARANCE = 4
/** Minimum gap between unrelated lines that do not truly intersect. */
export const LINE_CLEARANCE = 5
/** Segment ends are exempt from near-miss spacing (legitimate adjacency where
 * lines terminate together on a circle). */
export const END_TRIM = 8

export interface ClearanceIgnore {
  /** segments the probe legitimately sits on (compared by value) */
  segments?: Segment[]
  /** circle paths the probe legitimately sits on or coincides with (e.g. the
   * inner circle a third circle straddles by design, the probe itself when
   * already in the scene) — matched by value against strokes, marks, fill
   * boundaries, and fill holes */
  discs?: Circle[]
}

function sameSegment(a: Segment, b: { x1: number; y1: number; x2: number; y2: number }): boolean {
  return a.x1 === b.x1 && a.y1 === b.y1 && a.x2 === b.x2 && a.y2 === b.y2
}

function sameDisc(a: Circle, b: { cx: number; cy: number; r: number }): boolean {
  return a.cx === b.cx && a.cy === b.cy && a.r === b.r
}

/**
 * Minimum distance from the disc `shape` to every scene element (negative when
 * overlapping). Circle/arc strokes and fill boundaries measure to the circle's
 * *path* (arcs conservatively treated as full circles), so a mark fully inside
 * a filled disc — legible through its occlusion window — still scores well.
 */
export function discClearance(scene: Scene, shape: Circle, ignore: ClearanceIgnore = {}): number {
  const center = { x: shape.cx, y: shape.cy }
  const skipSegs = ignore.segments ?? []
  const skipDiscs = ignore.discs ?? []
  let min = Infinity

  for (const s of scene.strokes) {
    if (s.kind === 'line') {
      if (skipSegs.some((seg) => sameSegment(seg, s))) continue
      min = Math.min(min, segmentPointDistance(s, center) - shape.r)
    } else {
      if (skipDiscs.some((d) => sameDisc(d, s))) continue
      min = Math.min(min, Math.abs(dist({ x: s.cx, y: s.cy }, center) - s.r) - shape.r)
    }
  }
  for (const m of scene.marks) {
    if (skipDiscs.some((d) => sameDisc(d, m))) continue
    min = Math.min(min, dist({ x: m.cx, y: m.cy }, center) - m.r - shape.r)
  }
  for (const f of scene.fills) {
    if (!skipDiscs.some((d) => sameDisc(d, f))) {
      min = Math.min(min, Math.abs(dist({ x: f.cx, y: f.cy }, center) - f.r) - shape.r)
    }
    for (const h of f.holes ?? []) {
      if (skipDiscs.some((d) => sameDisc(d, h))) continue
      min = Math.min(min, Math.abs(dist({ x: h.cx, y: h.cy }, center) - h.r) - shape.r)
    }
  }
  return min
}

/**
 * True when `candidate` passes closer than LINE_CLEARANCE to a placed segment
 * away from either segment's ends. True crossings are not near-misses — they
 * are rejected separately as phantom intersections.
 */
export function lineNearMiss(
  candidate: Segment,
  placed: Segment[],
  clearance = LINE_CLEARANCE,
): boolean {
  const trimmed = trimSegment(candidate, END_TRIM)
  if (!trimmed) return false
  for (const other of placed) {
    const otherTrimmed = trimSegment(other, END_TRIM)
    if (!otherTrimmed) continue
    const d = segmentSegmentDistance(trimmed, otherTrimmed)
    if (d < clearance && !segmentIntersection(candidate, other)) return true
  }
  return false
}
