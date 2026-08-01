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
import { LINE_CLEARANCE, MARK_CLEARANCE, lineNearMiss } from './clearance'
import {
  Segment,
  Vec,
  clockAngle,
  clockToMath,
  dist,
  isInside,
  segmentIntersection,
  segmentPointDistance,
} from './geom'
import { PlacedMark, addConsonantMarks, requiredMarkRadius } from './marks'
import type { Rng } from './rng'
import { Scene, emptyScene, mergeScenes } from './sceneTypes'
import { validateConsonant } from './validate'
import { VowelFrame, addFrameMarks, buildVowelFrame } from './vowelFrame'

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
  /** consonant marks with their host lines, for clearance verification */
  markPlacements: PlacedMark[]
  /** rigor tier the layout was achieved at (0 = full clearances) */
  rigor: Rigor
  /**
   * Set on the two circles of a split diphthong (SPEC §5.5): both halves share
   * a `group` id; `side` says whether this circle carries the first ('left') or
   * second ('right') vowel quality. Used by the renderer to complete the right
   * circle's border across the overlap with its left partner.
   */
  diph?: { group: number; side: 'left' | 'right' }
}

/** 0 = full clearances; 1 = reduced gaps; 2 = topological validity only. */
export type Rigor = 0 | 1 | 2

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
  vowel: Vowel | null,
  cx: number,
  cy: number,
  rng: Rng,
  opts: LayoutSyllableOptions = {},
): SyllableUnit {
  // Consonants are placed greedily; a long chord placed early can deadlock a
  // later consonant (no crossing-free position left). Restart the whole
  // syllable with fresh seeded draws when that happens. Dense clusters get a
  // much larger budget — each restart costs around a millisecond and the
  // search is deterministic either way; 5+-consonant syllables genuinely
  // need the depth (/stɹɛŋθs/ regularly consumes over a thousand restarts).
  const maxRestarts = 40 + consonants.length ** 2 * (consonants.length >= 5 ? 45 : 10)
  // Direction strategy ladder: if one direction distribution exhausts the
  // whole budget, rerun with the other. The disc pinned to the bottom half
  // is where the rail/ladder heuristics work best, so the densest clusters
  // lead with it; everything else leads with the free/targeted distribution.
  const hasInner = consonants.some(
    (c) => PLACE_TEMPLATES[c.place].intersection === 'inner',
  )
  const modes: DirMode[] = !hasInner
    ? ['auto']
    : consonants.length >= 5
      ? ['bottom', 'auto']
      : ['auto', 'bottom']
  let lastError: LayoutError | null = null
  for (const dirMode of modes) {
    for (let restart = 0; restart < maxRestarts; restart++) {
      // Graduated rigor: hold out for full clearances first, relax when the
      // budget runs low, and finally accept anything topologically valid — a
      // syllable never fails for aesthetics alone. The stricter phases scale
      // with cluster size: dense syllables need real search time, while a
      // single consonant on a hard frame (heavy marks + traversing lines)
      // should escalate quickly instead of re-running hopeless sweeps.
      const phase = Math.min(Math.ceil(maxRestarts * 0.3), 8 + consonants.length * 4)
      const rigor: Rigor = restart < phase ? 0 : restart < phase * 2 ? 1 : 2
      try {
        return layoutSyllableOnce(consonants, vowel, cx, cy, rng, restart, rigor, dirMode, opts)
      } catch (e) {
        if (e instanceof LayoutError) {
          lastError = e
          continue
        }
        throw e
      }
    }
  }
  throw lastError ?? new LayoutError('Syllable layout failed')
}

/** How the inner circle's direction is drawn for a restart. */
type DirMode = 'auto' | 'bottom'

function layoutSyllableOnce(
  consonants: Consonant[],
  vowel: Vowel | null,
  cx: number,
  cy: number,
  rng: Rng,
  restart = 0,
  rigor: Rigor = 0,
  dirMode: DirMode = 'auto',
  opts: LayoutSyllableOptions = {},
): SyllableUnit {
  // The disc direction is an aesthetic freedom (SPEC §6), but inner-place
  // consonants must put their intersections inside the disc, and reading
  // order pins them to their angular window — aim the disc at their mean
  // reading position, mapped into [90°, 270°] so the disc sector never gets
  // clipped by the 12 o'clock wedge. Every third restart draws a fully
  // uniform direction instead, so mistuned targeting can't starve the
  // search. Syllables without inner-place consonants are always uniform.
  const innerIdxs = consonants
    .map((c, i) => (PLACE_TEMPLATES[c.place].intersection === 'inner' ? i : -1))
    .filter((i) => i >= 0)
  let dirOverride: number | undefined
  if (dirMode === 'bottom') {
    dirOverride = clockToMath(((180 + (rng() - 0.5) * 90) * Math.PI) / 180)
  } else if (innerIdxs.length > 0 && restart % 3 !== 2) {
    const meanFrac =
      innerIdxs.reduce((s, i) => s + i + 0.5, 0) / innerIdxs.length / consonants.length
    const clockDeg = 90 + meanFrac * 180 + (rng() - 0.5) * 90
    dirOverride = clockToMath((clockDeg * Math.PI) / 180)
  }
  const frame = buildVowelFrame(vowel, cx, cy, rng, dirOverride)
  const scene = emptyScene()
  mergeScenes(scene, frame.scene)
  // A vowel-less "empty" syllable carries consonants that were peeled off an
  // over-dense syllable (see layoutWord); its errors name it, not a vowel.
  const vlabel = vowel ? `vowel /${vowel.ipa}/` : 'empty syllable'

  // The start indicator hangs from 12 o'clock (SPEC §3); when reserved, no
  // consonant line may pass through its zone.
  const tickZone: Segment | null = opts.reserveTick
    ? { x1: cx, y1: cy - frame.outer.r, x2: cx, y2: cy - frame.outer.r + 20 }
    : null
  if (tickZone && frameViolatesTick(frame, tickZone)) {
    throw new LayoutError(
      `${vowel ? `Vowel /${vowel.ipa}/` : 'Empty syllable'} frame blocks the start-indicator zone`,
    )
  }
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

  layoutTrace?.push(
    `[r${restart} rigor${rigor} dir${Math.round(
      (clockAngle(frame.outer, { x: frame.inner.cx, y: frame.inner.cy }) * 180) / Math.PI,
    )}]`,
  )
  const placements: ConsonantPlacement[] = []
  const markPlacements: PlacedMark[] = []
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
          `No feasible angle for /${c.ipa}/ (${c.place}) on ${vlabel}`,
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
    const placedXs: PlacedX[] = []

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
        ? placeRailConsonant(consonant, rail, target, lower, upper, frame, placedLines, placedXs, rigor, rng)
        : null
      const sharedResult = railResult
        ? null
        : placeSharedConsonant(consonant, lower, upper, target, frame, placedLines, placedXs, rigor, rng)
      let result =
        railResult ??
        sharedResult ??
        placeConsonant(consonant, candidates, frame, placedLines, placedXs, rigor, rng, avoidArc)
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
            `${Math.round(lower)}° and ${Math.round(upper)}° for ${vlabel}`,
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
      placedXs.push({ p: result.geometry.intersection, markR: requiredMarkRadius(consonant) })
    }

    consonants.forEach((consonant, i) => {
      const result = results[i]!
      placements.push({ consonant, geometry: result.geometry, clockDeg: result.clockDeg })
      result.geometry.lines.forEach((line, li) => {
        // A shared line is already in the scene from its first consonant.
        if (li !== result.geometry.sharedIndex)
          scene.strokes.push({ kind: 'line', ...line, tag: 'line' })
      })
    })
    // Marks go in after ALL lines so clearance scoring sees the complete
    // stroke picture; a mark that cannot clear throws and restarts the
    // syllable (unless rigor is exhausted, when the least-bad spot is taken).
    // Frame marks first — they are confined to the inner boundary, so they
    // get first pick; at-intersection manner marks are reserved ahead.
    addFrameMarks(vowel, frame, scene, rng, {
      lenient: rigor === 2,
      tickZone: tickZone ?? undefined,
      reserved: placedXs
        .filter((x) => x.markR > 0)
        .map((x) => ({ cx: x.p.x, cy: x.p.y, r: x.markR })),
    })
    consonants.forEach((consonant, i) => {
      markPlacements.push(
        ...addConsonantMarks(scene, consonant, results[i]!.geometry, rng, rigor === 2),
      )
    })
  } else {
    addFrameMarks(vowel, frame, scene, rng, {
      lenient: rigor === 2,
      tickZone: tickZone ?? undefined,
    })
  }

  return { frame, placements, scene, markPlacements, rigor }
}

/**
 * The frame's own circles and marks may not sit under the start indicator
 * (SPEC §3: the tick touches no other line or circle); a violating frame is
 * redrawn by the restart loop.
 */
function frameViolatesTick(frame: VowelFrame, tickZone: Segment): boolean {
  const outer = frame.outer
  const samples = 4
  for (let i = 0; i <= samples; i++) {
    const p = {
      x: tickZone.x1 + ((tickZone.x2 - tickZone.x1) * i) / samples,
      y: tickZone.y1 + ((tickZone.y2 - tickZone.y1) * i) / samples,
    }
    for (const s of frame.scene.strokes) {
      if (s.kind === 'line') continue
      // The tick hangs off the outer circle by design — skip it.
      if (s.kind === 'circle' && s.cx === outer.cx && s.cy === outer.cy && s.r === outer.r) continue
      if (Math.abs(Math.hypot(s.cx - p.x, s.cy - p.y) - s.r) < 9) return true
    }
    for (const m of frame.scene.marks) {
      if (Math.hypot(m.cx - p.x, m.cy - p.y) - m.r < 9) return true
    }
    for (const f of frame.scene.fills) {
      if (f.cx === outer.cx && f.cy === outer.cy && f.r === outer.r) {
        // A filled outer circle is the edge the tick hangs from, but its
        // holes trace the inner circle's boundary — keep clear of those.
        for (const h of f.holes ?? []) {
          if (Math.abs(Math.hypot(h.cx - p.x, h.cy - p.y) - h.r) < 9) return true
        }
        continue
      }
      if (Math.hypot(f.cx - p.x, f.cy - p.y) - f.r < 9) return true
    }
  }
  return false
}

interface PlacedLine {
  seg: Segment
  template: LineTemplate
}

/** A placed intersection with the radius its at-intersection mark needs. */
interface PlacedX {
  p: Vec
  markR: number
}

interface RailPlan {
  firstIdeal: number
  spanDeg: number
}

/**
 * Quality rejections beyond phantom crossings: near-miss line spacing and
 * reserved space around intersections that carry at-intersection marks.
 * `placedSegs` must already exclude a shared partner line — it legitimately
 * hosts the new intersection.
 */
function qualityRejected(
  geometry: ConsonantGeometry,
  markR: number,
  placedSegs: Segment[],
  placedXs: PlacedX[],
  frame: VowelFrame,
  rigor: Rigor,
): boolean {
  if (rigor === 2) return false
  const lineGap = rigor === 0 ? LINE_CLEARANCE : 2
  const markGap = rigor === 0 ? MARK_CLEARANCE : 1
  const newLines = geometry.lines.filter((_, i) => i !== geometry.sharedIndex)
  for (const line of newLines) {
    if (lineNearMiss(line, placedSegs, lineGap)) return true
    for (const x of placedXs) {
      if (x.markR > 0 && segmentPointDistance(line, x.p) < x.markR + markGap) return true
    }
  }
  const X = geometry.intersection
  if (markR > 0) {
    for (const seg of placedSegs) {
      if (segmentPointDistance(seg, X) < markR + markGap) return true
    }
    // The mark drawn around X may not straddle the frame's circle paths.
    const inner = frame.inner
    const outer = frame.outer
    if (Math.abs(dist(X, { x: inner.cx, y: inner.cy }) - inner.r) < markR + markGap) return true
    if (Math.abs(dist(X, { x: outer.cx, y: outer.cy }) - outer.r) < markR + markGap) return true
  }
  for (const x of placedXs) {
    if (dist(X, x.p) < markR + x.markR + markGap) return true
  }
  return false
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
  placedXs: PlacedX[],
  rigor: Rigor,
  rng: Rng,
): { geometry: ConsonantGeometry; clockDeg: number } | null {
  const template = PLACE_TEMPLATES[consonant.place]
  const markR = requiredMarkRadius(consonant)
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
    if (cos < 0.3) {
      layoutTrace?.push(`rail:cos${cos.toFixed(2)}`)
      continue
    }
    const radius = depth / cos
    if (radius < R * 0.2 || radius > R * 0.9) {
      layoutTrace?.push(`rail:radius${Math.round(radius)}`)
      continue
    }
    const rayMath = clockToMath(targetRad)
    const X: Vec = {
      x: frame.outer.cx + radius * Math.cos(rayMath),
      y: frame.outer.cy + radius * Math.sin(rayMath),
    }
    if (isInside(frame.inner, X, -5)) {
      layoutTrace?.push('rail:inInner')
      continue // must be in the ring
    }
    const phi = bisectorMath + Math.PI / 2

    for (let attempt = 0; attempt < 8; attempt++) {
      const geometry = buildConsonantWithFixedLine(template, X, phi, frame, rng)
      if (!geometry) {
        layoutTrace?.push('rail:noGeom')
        break
      }
      if (validateConsonant(consonant.place, geometry, frame).length !== 0) {
        layoutTrace?.push('rail:invalid')
        continue
      }
      if (crossesAny(geometry.lines, placedLines.map((l) => l.seg))) {
        layoutTrace?.push('rail:cross')
        continue
      }
      if (qualityRejected(geometry, markR, placedLines.map((l) => l.seg), placedXs, frame, rigor)) {
        layoutTrace?.push('rail:quality')
        continue
      }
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
  placedXs: PlacedX[],
  rigor: Rigor,
  rng: Rng,
): { geometry: ConsonantGeometry; clockDeg: number } | null {
  const placeTemplate = PLACE_TEMPLATES[consonant.place]
  const markR = requiredMarkRadius(consonant)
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
        if (placedXs.some((x) => Math.hypot(x.p.x - X.x, x.p.y - X.y) < 13)) continue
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
        const otherSegs = placedLines.filter((l) => l !== placed).map((l) => l.seg)
        if (crossesAny([other, other], otherSegs)) continue
        if (qualityRejected(geometry, markR, otherSegs, placedXs, frame, rigor)) continue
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
  placedXs: PlacedX[],
  rigor: Rigor,
  rng: Rng,
  avoidArc: [number, number] | null = null,
): { geometry: ConsonantGeometry; clockDeg: number } | null {
  const markR = requiredMarkRadius(consonant)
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
      if (qualityRejected(geometry, markR, placedLines.map((l) => l.seg), placedXs, frame, rigor)) continue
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

export { PLACE_TEMPLATES }
