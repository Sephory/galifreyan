import type { Consonant, Vowel } from '../types'
import {
  ConsonantGeometry,
  LayoutError,
  LineTemplate,
  PLACE_TEMPLATES,
  buildConsonantAt,
  buildConsonantWithFixedLine,
  buildSingleLineAt,
  pickIntersectionPoint,
  templatesEqual,
} from './consonantTemplates'
import {
  Segment,
  Vec,
  clockAngle,
  clockToMath,
  isInside,
  segmentIntersection,
  segmentPointDistance,
} from './geom'
import { addConsonantMarks } from './marks'
import type { Rng } from './rng'
import { Scene, emptyScene, mergeScenes } from './sceneTypes'
import { validateConsonant } from './validate'
import { VowelFrame, buildVowelFrame } from './vowelFrame'

export interface ConsonantPlacement {
  consonant: Consonant
  geometry: ConsonantGeometry
  /** clock angle (degrees, 0 at 12 o'clock, clockwise) of the intersection */
  clockDeg: number
}

export interface SyllableUnit {
  frame: VowelFrame
  placements: ConsonantPlacement[]
  scene: Scene
}

const START_WEDGE_DEG = 24 // reserved around 12 o'clock for the start indicator
const ANGLE_STEP_DEG = 3

/** Dev-only trace hook: set to an array to collect placement decisions. */
export let layoutTrace: string[] | null = null
export function setLayoutTrace(target: string[] | null): void {
  layoutTrace = target
}

/**
 * Lay out one syllable circle: the vowel frame plus its consonants in
 * clockwise reading order from 12 o'clock (SPEC §3).
 */
export interface LayoutSyllableOptions {
  /** keep lines clear of the 12 o'clock start-indicator zone (SPEC §3) */
  reserveTick?: boolean
}

export function layoutSyllable(
  consonants: Consonant[],
  vowel: Vowel,
  cx: number,
  cy: number,
  rng: Rng,
  opts: LayoutSyllableOptions = {},
): SyllableUnit {
  // Consonants are placed greedily; a long chord placed early can deadlock a
  // later consonant (no crossing-free position left). Restart the whole
  // syllable with fresh seeded draws when that happens. Dense clusters get a
  // much larger budget — each restart costs well under a millisecond and the
  // search is deterministic either way.
  const maxRestarts = 40 + consonants.length ** 2 * (consonants.length >= 5 ? 25 : 10)
  let lastError: LayoutError | null = null
  for (let restart = 0; restart < maxRestarts; restart++) {
    try {
      return layoutSyllableOnce(consonants, vowel, cx, cy, rng, restart, opts)
    } catch (e) {
      if (e instanceof LayoutError) {
        lastError = e
        continue
      }
      throw e
    }
  }
  throw lastError ?? new LayoutError('Syllable layout failed')
}

function layoutSyllableOnce(
  consonants: Consonant[],
  vowel: Vowel,
  cx: number,
  cy: number,
  rng: Rng,
  restart = 0,
  opts: LayoutSyllableOptions = {},
): SyllableUnit {
  const frame = buildVowelFrame(vowel, cx, cy, rng)
  const scene = emptyScene()
  mergeScenes(scene, frame.scene)

  // The start indicator hangs from 12 o'clock (SPEC §3); when reserved, no
  // consonant line may pass through its zone.
  const tickZone: Segment | null = opts.reserveTick
    ? { x1: cx, y1: cy - frame.outer.r, x2: cx, y2: cy - frame.outer.r + 20 }
    : null
  const violatesTick = (geometry: ConsonantGeometry): boolean => {
    if (!tickZone) return false
    for (const line of geometry.lines) {
      for (let i = 0; i <= 4; i++) {
        const p = {
          x: tickZone.x1 + ((tickZone.x2 - tickZone.x1) * i) / 4,
          y: tickZone.y1 + ((tickZone.y2 - tickZone.y1) * i) / 4,
        }
        if (segmentPointDistance(line, p) < 9) return true
      }
    }
    return false
  }

  const placements: ConsonantPlacement[] = []
  const n = consonants.length
  if (n > 0) {
    const span = 360 - START_WEDGE_DEG * 2
    // Reading order only requires strictly increasing angles; the gap is for
    // visual separation, so keep it modest to leave room in dense clusters.
    const minGap = Math.min(16, span / (n + 1))
    const endDeg = 360 - START_WEDGE_DEG

    // Feasible angles per consonant, probed deterministically. Ring places are
    // blocked near a front vowel's tangent direction; inner places are confined
    // to the sector the inner disc subtends. Probing covers both uniformly.
    const feasible = consonants.map((c) => {
      const degs: number[] = []
      for (let deg = START_WEDGE_DEG; deg <= endDeg; deg += ANGLE_STEP_DEG) {
        const clock = (deg * Math.PI) / 180
        if (pickIntersectionPoint(c.place, clock, frame, () => 0.5)) degs.push(deg)
      }
      if (degs.length === 0) {
        throw new LayoutError(
          `No feasible angle for /${c.ipa}/ (${c.place}) on vowel /${vowel.ipa}/`,
        )
      }
      return degs
    })

    // Even spacing first; after a few failed restarts, explore random
    // schedules — a fixed schedule can repeatedly collide with a vowel's
    // infeasible sectors no matter how line directions are redrawn.
    let ideals: number[]
    if (restart < 4) {
      ideals = consonants.map((_, i) => START_WEDGE_DEG + ((i + 0.5) * span) / n)
    } else {
      ideals = consonants
        .map(() => START_WEDGE_DEG + rng() * span)
        .sort((a, b) => a - b)
    }

    // Detect runs of ≥2 consecutive ring consonants with identical line
    // templates (e.g. several alveolars): plan a shared rail for each run,
    // keyed by the run's first reading index.
    const railPlans = new Map<number, RailPlan>()
    for (let i = 0; i < n; ) {
      const t0 = PLACE_TEMPLATES[consonants[i].place]
      let j = i + 1
      while (
        j < n &&
        PLACE_TEMPLATES[consonants[j].place].intersection === 'ring' &&
        t0.intersection === 'ring' &&
        templatesEqual(PLACE_TEMPLATES[consonants[j].place].lines[0], t0.lines[0]) &&
        templatesEqual(PLACE_TEMPLATES[consonants[j].place].lines[1], t0.lines[1])
      ) {
        j++
      }
      if (j - i >= 2) {
        // Compress the run into a compact block: a short rail is shallower,
        // stays near the rim, and leaves the disc region free. Place the
        // block away from the inner disc's angular sector, on whichever side
        // reading order requires relative to inner-region consonants.
        const len = j - i
        const spacing = 22 + (restart % 4) * 3 // vary block tightness per restart
        const blockSpan = (len - 1) * spacing
        const dirClock =
          ((clockAngle(frame.outer, { x: frame.inner.cx, y: frame.inner.cy }) * 180) / Math.PI + 360) % 360
        const innerAfterRun = consonants.some(
          (c, k) => k >= j && PLACE_TEMPLATES[c.place].intersection === 'inner',
        )
        const innerBeforeRun = consonants.some(
          (c, k) => k < i && PLACE_TEMPLATES[c.place].intersection === 'inner',
        )
        let center: number
        if (innerAfterRun && !innerBeforeRun) {
          center = dirClock - 115 // block before the sector
        } else if (innerBeforeRun && !innerAfterRun) {
          center = dirClock + 115 // block after the sector
        } else {
          center = (ideals[i] + ideals[j - 1]) / 2
        }
        const blockStart = Math.min(
          Math.max(center - blockSpan / 2, START_WEDGE_DEG + 8),
          360 - START_WEDGE_DEG - 8 - blockSpan,
        )
        for (let k = 0; k < len; k++) ideals[i + k] = blockStart + k * spacing
        railPlans.set(i, { firstIdeal: ideals[i], spanDeg: blockSpan })
      }
      i = j
    }

    // Placement order ≠ reading order: rail runs claim their compact rail
    // first, then inner-region consonants take their sector, then the rest —
    // within each class, reading order so sharing chains build neighbor to
    // neighbor. Reading order is enforced by the final angles alone.
    const runMember = new Set<number>()
    for (const [first] of railPlans) {
      const t0 = PLACE_TEMPLATES[consonants[first].place]
      for (let k = first; k < n; k++) {
        const tk = PLACE_TEMPLATES[consonants[k].place]
        if (
          tk.intersection === 'ring' &&
          templatesEqual(tk.lines[0], t0.lines[0]) &&
          templatesEqual(tk.lines[1], t0.lines[1])
        ) {
          runMember.add(k)
        } else {
          break
        }
      }
    }
    // Two viable claims on the disc region: inner-region consonants (their
    // geometry is most constrained) or rail runs (whose rungs transit the
    // disc). They fail in different scenarios, so alternate per restart.
    const innerFirst = restart % 2 === 0
    const priority = (i: number) => {
      const isInner = PLACE_TEMPLATES[consonants[i].place].intersection === 'inner'
      if (isInner) return innerFirst ? 0 : 1
      if (runMember.has(i)) return innerFirst ? 1 : 0
      return 2
    }
    const order = consonants
      .map((_, i) => i)
      .sort((a, b) => priority(a) - priority(b) || a - b)

    const assigned: Array<number | null> = consonants.map(() => null)
    const results: Array<{ geometry: ConsonantGeometry; clockDeg: number } | null> =
      consonants.map(() => null)
    const placedLines: PlacedLine[] = []
    const placedXs: Vec[] = []

    for (const idx of order) {
      const consonant = consonants[idx]
      // Window bounds from already-assigned angles, reserving minGap-sized
      // room for every not-yet-placed consonant that reads between them.
      const unassignedBetween = (a: number, b: number) => {
        let count = 0
        for (let k = a + 1; k < b; k++) if (assigned[k] === null) count++
        return count
      }
      let lower = START_WEDGE_DEG + unassignedBetween(-1, idx) * minGap
      let upper = 360 - START_WEDGE_DEG - unassignedBetween(idx, n) * minGap
      assigned.forEach((deg, j) => {
        if (deg === null) return
        if (j < idx) lower = Math.max(lower, deg + (unassignedBetween(j, idx) + 1) * minGap)
        if (j > idx) upper = Math.min(upper, deg - (unassignedBetween(idx, j) + 1) * minGap)
      })
      const jitter = (rng() - 0.5) * Math.min(16, span / n / 3)
      const target = Math.min(Math.max(ideals[idx] + jitter, lower), upper)
      const candidates = feasible[idx]
        .filter((d) => d >= lower && d <= upper)
        .sort((a, b) => Math.abs(a - target) - Math.abs(b - target))

      // A run of same-template ring consonants gets a deliberate "rail": one
      // wide chord spanning the whole run, which later members share as a
      // ladder. Otherwise prefer sharing, then independent placement.
      // Inner-region consonants keep their lines clear of any planned rail
      // block, so the block's rungs can later reach the disc unobstructed.
      const avoidArc =
        PLACE_TEMPLATES[consonant.place].intersection === 'inner' && railPlans.size > 0
          ? [...railPlans.values()].map((plan): [number, number] => [
              plan.firstIdeal - 14,
              plan.firstIdeal + plan.spanDeg + 14,
            ])[0]
          : null

      const rail = railPlans.get(idx)
      const railResult = rail
        ? placeRailConsonant(consonant, rail, target, lower, upper, frame, placedLines, rng)
        : null
      const sharedResult = railResult
        ? null
        : placeSharedConsonant(consonant, lower, upper, target, frame, placedLines, placedXs, rng)
      let result =
        railResult ??
        sharedResult ??
        placeConsonant(consonant, candidates, frame, placedLines, rng, avoidArc)
      if (result && violatesTick(result.geometry)) result = null
      layoutTrace?.push(
        `${consonant.ipa}[${Math.round(lower)},${Math.round(upper)}]t${Math.round(target)}` +
          `${rail ? (railResult ? '=rail' : '!rail') : ''}` +
          `${sharedResult ? '=shared' : ''}` +
          `${result ? `@${Math.round(result.clockDeg)}` : '=FAIL'}`,
      )
      if (!result) {
        throw new LayoutError(
          `Cannot place /${consonant.ipa}/ (${consonant.place}) between ` +
            `${Math.round(lower)}° and ${Math.round(upper)}° for vowel /${vowel.ipa}/`,
        )
      }
      assigned[idx] = result.clockDeg
      results[idx] = result
      const templates = PLACE_TEMPLATES[consonant.place].lines
      result.geometry.lines.forEach((seg, li) => {
        if (li !== result.geometry.sharedIndex) {
          placedLines.push({ seg, template: templates[li] })
        }
      })
      placedXs.push(result.geometry.intersection)
    }

    consonants.forEach((consonant, i) => {
      const result = results[i]!
      placements.push({ consonant, geometry: result.geometry, clockDeg: result.clockDeg })
      addConsonantScene(scene, consonant, result.geometry, rng)
    })
  }

  return { frame, placements, scene }
}

interface PlacedLine {
  seg: Segment
  template: LineTemplate
}

interface RailPlan {
  firstIdeal: number
  spanDeg: number
}

/**
 * Place the first consonant of a same-template run on a deliberately wide
 * chord (the "rail") whose arc spans the whole run, so later run members can
 * share it ladder-style.
 */
function placeRailConsonant(
  consonant: Consonant,
  rail: RailPlan,
  targetDeg: number,
  minDeg: number,
  maxDeg: number,
  frame: VowelFrame,
  placedLines: PlacedLine[],
  rng: Rng,
): { geometry: ConsonantGeometry; clockDeg: number } | null {
  const template = PLACE_TEMPLATES[consonant.place]
  const R = frame.outer.r
  const bisectorClock = ((rail.firstIdeal + rail.spanDeg / 2) * Math.PI) / 180
  const bisectorMath = clockToMath(bisectorClock)
  const clampedTarget = Math.min(Math.max(targetDeg, minDeg), maxDeg)
  const targetRad = (clampedTarget * Math.PI) / 180

  for (const extraArc of [25, 33, 15, 41, 8]) {
    const halfArc = Math.min((rail.spanDeg / 2 + extraArc) * (Math.PI / 180), (72 * Math.PI) / 180)
    const depth = R * Math.cos(halfArc)
    const delta = Math.abs(targetRad - bisectorClock)
    const cos = Math.cos(delta)
    if (cos < 0.3) continue
    const radius = depth / cos
    if (radius < R * 0.2 || radius > R * 0.9) continue
    const rayMath = clockToMath(targetRad)
    const X: Vec = {
      x: frame.outer.cx + radius * Math.cos(rayMath),
      y: frame.outer.cy + radius * Math.sin(rayMath),
    }
    if (isInside(frame.inner, X, -5)) continue // must be in the ring
    const phi = bisectorMath + Math.PI / 2

    for (let attempt = 0; attempt < 8; attempt++) {
      const geometry = buildConsonantWithFixedLine(template, X, phi, frame, rng)
      if (!geometry) break
      if (validateConsonant(consonant.place, geometry, frame).length !== 0) continue
      if (crossesAny(geometry.lines, placedLines.map((l) => l.seg))) continue
      return { geometry, clockDeg: clampedTarget }
    }
  }
  return null
}

/**
 * Try to place `consonant` by reusing a compatible placed line as one of its
 * two lines: pick an intersection point ON that line in the allowed clock
 * range and region, then build only the other line through it.
 */
function placeSharedConsonant(
  consonant: Consonant,
  minDeg: number,
  maxDeg: number,
  targetDeg: number,
  frame: VowelFrame,
  placedLines: PlacedLine[],
  placedXs: Vec[],
  rng: Rng,
): { geometry: ConsonantGeometry; clockDeg: number } | null {
  const placeTemplate = PLACE_TEMPLATES[consonant.place]
  // Most recently placed lines first — sharing with a neighbor reads best.
  // Prefer reusing a disc-transiting line (its template is not 'must-not'):
  // that adds no new line through the inner disc, leaving room for
  // inner-region consonants.
  const recent = [...placedLines]
    .reverse()
    .slice(0, 6)
    .sort((a, b) => {
      const transitA = a.template.traverse !== 'must-not' ? 0 : 1
      const transitB = b.template.traverse !== 'must-not' ? 0 : 1
      return transitA - transitB
    })
  for (const placed of recent) {
    for (const sharedIndex of [0, 1] as const) {
      const sharedTemplate = placeTemplate.lines[sharedIndex]
      if (!templatesEqual(sharedTemplate, placed.template)) continue
      const otherTemplate = placeTemplate.lines[sharedIndex === 0 ? 1 : 0]

      // Scan the segment systematically for points satisfying region, the
      // reading-order window, and clearance — then try nearest-to-ideal first.
      const valid: Array<{ X: Vec; deg: number }> = []
      const steps = 36
      for (let k = 1; k < steps; k++) {
        const t = k / steps
        const X: Vec = {
          x: placed.seg.x1 + (placed.seg.x2 - placed.seg.x1) * t,
          y: placed.seg.y1 + (placed.seg.y2 - placed.seg.y1) * t,
        }
        const inInner = isInside(frame.inner, X, 5)
        if (placeTemplate.intersection === 'inner' ? !inInner : isInside(frame.inner, X, -5)) continue
        if (!isInside(frame.outer, X, 5)) continue
        const deg = (clockAngle(frame.outer, X) * 180) / Math.PI
        if (deg < minDeg || deg > maxDeg) continue
        if (Math.abs(deg - targetDeg) > 110) continue
        if (placedXs.some((p) => Math.hypot(p.x - X.x, p.y - X.y) < 13)) continue
        valid.push({ X, deg })
      }
      valid.sort((a, b) => Math.abs(a.deg - targetDeg) - Math.abs(b.deg - targetDeg))

      for (const { X, deg } of valid.slice(0, 12)) {
        const other = buildSingleLineAt(otherTemplate, X, frame, rng)
        if (!other) continue
        const lines: [Segment, Segment] =
          sharedIndex === 0 ? [placed.seg, other] : [other, placed.seg]
        const geometry: ConsonantGeometry = { lines, intersection: X, sharedIndex }
        if (validateConsonant(consonant.place, geometry, frame).length !== 0) continue
        // The new line may cross only its shared partner (at X).
        if (crossesAny([other, other], placedLines.filter((l) => l !== placed).map((l) => l.seg))) {
          continue
        }
        return { geometry, clockDeg: deg }
      }
    }
  }
  return null
}

/** Clock angle (degrees) of a point relative to the outer circle's center. */
function clockDegOf(frame: VowelFrame, p: Vec): number {
  return (clockAngle(frame.outer, p) * 180) / Math.PI
}

/** Does either line put an outer endpoint inside the arc to avoid? */
function entersArc(
  geometry: ConsonantGeometry,
  frame: VowelFrame,
  arc: [number, number],
): boolean {
  for (const line of geometry.lines) {
    for (const p of [
      { x: line.x1, y: line.y1 },
      { x: line.x2, y: line.y2 },
    ]) {
      const deg = clockDegOf(frame, p)
      if (deg >= arc[0] && deg <= arc[1]) return true
    }
  }
  return false
}

function placeConsonant(
  consonant: Consonant,
  candidates: number[],
  frame: VowelFrame,
  placedLines: PlacedLine[],
  rng: Rng,
  avoidArc: [number, number] | null = null,
): { geometry: ConsonantGeometry; clockDeg: number } | null {
  // Cycle through radius preferences so neighboring ring chords can nest at
  // different depths instead of interleaving (which would cross).
  const RADIUS_BIASES = [0.8, 0.3, 0.55, 0.95, 0.15, 0.7, 0.4, 0.9, 0.25, 0.6, 0.85, 0.45]
  for (const deg of candidates) {
    const clock = (deg * Math.PI) / 180
    for (let attempt = 0; attempt < 12; attempt++) {
      const P: Vec | null = pickIntersectionPoint(
        consonant.place,
        clock,
        frame,
        rng,
        RADIUS_BIASES[attempt],
      )
      if (!P) continue // this radius bias is infeasible here; try another
      const geometry = buildConsonantAt(consonant.place, P, frame, rng)
      if (!geometry) continue
      if (validateConsonant(consonant.place, geometry, frame).length !== 0) continue
      // SPEC §4.1: every intersection is a consonant. Lines of different
      // consonants must not cross, or the crossing reads as a phantom one.
      if (crossesAny(geometry.lines, placedLines.map((l) => l.seg))) continue
      if (avoidArc && entersArc(geometry, frame, avoidArc)) continue
      return { geometry, clockDeg: deg }
    }
  }
  return null
}

function crossesAny(lines: [Segment, Segment], placed: Segment[]): boolean {
  for (const line of lines) {
    for (const other of placed) {
      if (segmentIntersection(line, other)) return true
    }
  }
  return false
}

function addConsonantScene(
  scene: Scene,
  consonant: Consonant,
  geometry: ConsonantGeometry,
  rng: Rng,
): void {
  geometry.lines.forEach((line, i) => {
    // A shared line is already in the scene from its first consonant.
    if (i !== geometry.sharedIndex) scene.strokes.push({ kind: 'line', ...line })
  })
  addConsonantMarks(scene, consonant, geometry, rng)
}

export { PLACE_TEMPLATES }
