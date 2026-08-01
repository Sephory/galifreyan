import type { Consonant } from '../types'
import { MARK_CLEARANCE, discClearance } from './clearance'
import { ConsonantGeometry, LayoutError } from './consonantTemplates'
import { Circle, Segment, Vec, dist } from './geom'
import type { Rng } from './rng'
import type { Scene } from './sceneTypes'
import { SMALL_DOT_R } from './vowelFrame'

/** Mark sizes in scene units (outer radius = 100). SPEC leaves these to us. */
export const MANNER_DOT_R = 6
export const MANNER_CIRCLE_R = 10
export const PLOSIVE_CIRCLE_R = 7

/** Marks whose position is fixed at the intersection tolerate a smaller gap
 * than displaced marks, which are free to move along their line. */
const AT_INTERSECTION_MIN = 2
/** A displaced mark below MARK_CLEARANCE but above this still renders (least-
 * bad fallback); below it the syllable attempt fails and restarts. */
const SOFT_FLOOR = 1

/** A placed mark unit (a triplet is one unit) with its host lines, kept for
 * clearance verification — hosts are exempt because the mark sits on them. */
export interface PlacedMark {
  circles: Circle[]
  hostSegments: Segment[]
}

/** Space to reserve around an intersection for its at-intersection mark. */
export function requiredMarkRadius(consonant: Consonant): number {
  switch (consonant.manner) {
    case 'trill':
    case 'tap':
      return MANNER_DOT_R
    case 'approximant':
    case 'lateral':
      return MANNER_CIRCLE_R
    default:
      return 0
  }
}

interface HalfLine {
  seg: Segment
  from: Vec
  dir: Vec
  length: number
}

/** The two half-lines of a segment on either side of the intersection. */
function halfLines(line: Segment, X: Vec): HalfLine[] {
  const ends: Vec[] = [
    { x: line.x1, y: line.y1 },
    { x: line.x2, y: line.y2 },
  ]
  return ends.map((end) => {
    const length = dist(X, end)
    return {
      seg: line,
      from: X,
      dir: length < 1e-6 ? { x: 1, y: 0 } : { x: (end.x - X.x) / length, y: (end.y - X.y) / length },
      length,
    }
  })
}

/**
 * Half-lines a displaced mark may sit on. SPEC §4.1: a shared line carries a
 * mark only if it applies to both consonants — this renderer never marks
 * shared lines, so only the consonant's own (unshared) line qualifies.
 */
function markableHalves(geometry: ConsonantGeometry): HalfLine[] {
  const lines =
    geometry.sharedIndex === null
      ? geometry.lines
      : [geometry.lines[geometry.sharedIndex === 0 ? 1 : 0]]
  return lines
    .flatMap((line) => halfLines(line, geometry.intersection))
    .sort((a, b) => b.length - a.length)
}

function pointAt(h: HalfLine, t: number): Vec {
  return { x: h.from.x + h.dir.x * t, y: h.from.y + h.dir.y * t }
}

const DISPLACED_STEPS = 13

/**
 * Find a clear spot for a displaced mark (plosive circle, nasal dot) along the
 * consonant's markable half-lines: scan a deterministic grid, keep candidates
 * clearing MARK_CLEARANCE, and pick the one nearest a seeded preference.
 * Exactly one rng draw regardless of outcome, so the stream stays stable.
 */
function placeDisplaced(
  scene: Scene,
  geometry: ConsonantGeometry,
  r: number,
  rng: Rng,
  lenient: boolean,
  label: string,
): { p: Vec; host: Segment } {
  const pref = rng()
  let best: { p: Vec; host: Segment; score: number } | null = null
  for (const h of markableHalves(geometry)) {
    const tMin = Math.max(0.3 * h.length, r * 2)
    const tMax = 0.85 * h.length
    if (tMax <= tMin) continue
    const tPref = tMin + pref * (tMax - tMin)
    let chosen: { p: Vec; offPref: number } | null = null
    for (let k = 0; k < DISPLACED_STEPS; k++) {
      const t = tMin + ((tMax - tMin) * k) / (DISPLACED_STEPS - 1)
      const p = pointAt(h, t)
      const score = discClearance(scene, { cx: p.x, cy: p.y, r }, { segments: [h.seg] })
      if (best === null || score > best.score) best = { p, host: h.seg, score }
      if (score < MARK_CLEARANCE) continue
      const offPref = Math.abs(t - tPref)
      if (chosen === null || offPref < chosen.offPref) chosen = { p, offPref }
    }
    if (chosen) return { p: chosen.p, host: h.seg }
  }
  if (best && (lenient || best.score >= SOFT_FLOOR)) return { p: best.p, host: best.host }
  throw new LayoutError(`No clear position for ${label} mark`)
}

const TRIPLET_STEPS = 9

/** Clear spot for the voiceless dot triplet, scanning half × side × position. */
function placeTriplet(
  scene: Scene,
  geometry: ConsonantGeometry,
  rng: Rng,
  lenient: boolean,
  label: string,
): { dots: Vec[]; host: Segment } {
  const pref = rng()
  const offset = SMALL_DOT_R * 2.4
  const spacing = SMALL_DOT_R * 3
  const halves = markableHalves(geometry)
  // Second-longest half first: keeps the triplet off the longest half, where
  // a displaced plosive/nasal mark prefers to sit.
  const ordered = halves.length > 1 ? [...halves.slice(1), halves[0]] : halves
  let best: { dots: Vec[]; host: Segment; score: number } | null = null
  for (const h of ordered) {
    const aMin = Math.max(0.25 * h.length, spacing + SMALL_DOT_R)
    const aMax = 0.85 * h.length - spacing
    if (aMax <= aMin) continue
    const aPref = aMin + pref * (aMax - aMin)
    const normal = { x: -h.dir.y, y: h.dir.x }
    let chosen: { dots: Vec[]; offPref: number } | null = null
    for (const side of [1, -1]) {
      for (let k = 0; k < TRIPLET_STEPS; k++) {
        const along = aMin + ((aMax - aMin) * k) / (TRIPLET_STEPS - 1)
        const dots = [-1, 0, 1].map((j) => {
          const q = pointAt(h, along + j * spacing)
          return { x: q.x + normal.x * offset * side, y: q.y + normal.y * offset * side }
        })
        const score = Math.min(
          ...dots.map((q) =>
            discClearance(scene, { cx: q.x, cy: q.y, r: SMALL_DOT_R }, { segments: [h.seg] }),
          ),
        )
        if (best === null || score > best.score) best = { dots, host: h.seg, score }
        if (score < MARK_CLEARANCE) continue
        const offPref = Math.abs(along - aPref)
        if (chosen === null || offPref < chosen.offPref) chosen = { dots, offPref }
      }
    }
    if (chosen) return { dots: chosen.dots, host: h.seg }
  }
  if (best && (lenient || best.score >= SOFT_FLOOR)) return { dots: best.dots, host: best.host }
  throw new LayoutError(`No clear position for voiceless dots of ${label}`)
}

/** An at-intersection mark cannot move; if the reserved space around the
 * intersection was still invaded (e.g. by a frame circle), fail the attempt. */
function checkAtIntersection(
  scene: Scene,
  X: Vec,
  r: number,
  geometry: ConsonantGeometry,
  lenient: boolean,
  label: string,
): void {
  if (lenient) return
  const score = discClearance(scene, { cx: X.x, cy: X.y, r }, { segments: [...geometry.lines] })
  if (score < AT_INTERSECTION_MIN) {
    throw new LayoutError(`No room for ${label} mark at its intersection`)
  }
}

/**
 * Add the manner mark (SPEC §4.3) and voiceless dots (§4.4) for one consonant.
 * Marks sit at the intersection except plosive and nasal, which are
 * deliberately displaced along a line. The scene must already contain every
 * line of the syllable so clearance scoring sees all obstacles.
 */
export function addConsonantMarks(
  scene: Scene,
  consonant: Consonant,
  geometry: ConsonantGeometry,
  rng: Rng,
  lenient = false,
): PlacedMark[] {
  const X = geometry.intersection
  const placed: PlacedMark[] = []
  const atXHosts = (): Segment[] => [...geometry.lines]

  switch (consonant.manner) {
    case 'plosive': {
      const { p, host } = placeDisplaced(scene, geometry, PLOSIVE_CIRCLE_R, rng, lenient, `plosive /${consonant.ipa}/`)
      scene.strokes.push({ kind: 'circle', cx: p.x, cy: p.y, r: PLOSIVE_CIRCLE_R, tag: 'manner' })
      placed.push({ circles: [{ cx: p.x, cy: p.y, r: PLOSIVE_CIRCLE_R }], hostSegments: [host] })
      break
    }
    case 'nasal': {
      const { p, host } = placeDisplaced(scene, geometry, MANNER_DOT_R, rng, lenient, `nasal /${consonant.ipa}/`)
      scene.marks.push({ kind: 'dot', cx: p.x, cy: p.y, r: MANNER_DOT_R, tag: 'manner' })
      placed.push({ circles: [{ cx: p.x, cy: p.y, r: MANNER_DOT_R }], hostSegments: [host] })
      break
    }
    case 'trill':
      checkAtIntersection(scene, X, MANNER_DOT_R, geometry, lenient, `trill /${consonant.ipa}/`)
      scene.marks.push({ kind: 'dot', cx: X.x, cy: X.y, r: MANNER_DOT_R, tag: 'manner' })
      placed.push({ circles: [{ cx: X.x, cy: X.y, r: MANNER_DOT_R }], hostSegments: atXHosts() })
      break
    case 'tap': {
      checkAtIntersection(scene, X, MANNER_DOT_R, geometry, lenient, `tap /${consonant.ipa}/`)
      const h = halfLines(geometry.lines[0], X)[0]
      scene.marks.push({
        kind: 'halfDot',
        cx: X.x,
        cy: X.y,
        r: MANNER_DOT_R,
        angle: Math.atan2(h.dir.y, h.dir.x),
        tag: 'manner',
      })
      placed.push({ circles: [{ cx: X.x, cy: X.y, r: MANNER_DOT_R }], hostSegments: atXHosts() })
      break
    }
    case 'fricative':
      break
    case 'approximant':
      checkAtIntersection(scene, X, MANNER_CIRCLE_R, geometry, lenient, `approximant /${consonant.ipa}/`)
      scene.strokes.push({ kind: 'circle', cx: X.x, cy: X.y, r: MANNER_CIRCLE_R, tag: 'manner' })
      placed.push({ circles: [{ cx: X.x, cy: X.y, r: MANNER_CIRCLE_R }], hostSegments: atXHosts() })
      break
    case 'lateral': {
      checkAtIntersection(scene, X, MANNER_CIRCLE_R, geometry, lenient, `lateral /${consonant.ipa}/`)
      const h = halfLines(geometry.lines[0], X)[0]
      const base = Math.atan2(h.dir.y, h.dir.x)
      scene.strokes.push({
        kind: 'arc',
        cx: X.x,
        cy: X.y,
        r: MANNER_CIRCLE_R,
        startAngle: base,
        endAngle: base + Math.PI,
        tag: 'manner',
      })
      placed.push({ circles: [{ cx: X.x, cy: X.y, r: MANNER_CIRCLE_R }], hostSegments: atXHosts() })
      break
    }
  }

  if (!consonant.voiced) {
    const { dots, host } = placeTriplet(scene, geometry, rng, lenient, `/${consonant.ipa}/`)
    for (const q of dots) {
      scene.marks.push({ kind: 'dot', cx: q.x, cy: q.y, r: SMALL_DOT_R, tag: 'voicing' })
    }
    placed.push({
      circles: dots.map((q) => ({ cx: q.x, cy: q.y, r: SMALL_DOT_R })),
      hostSegments: [host],
    })
  }

  return placed
}
