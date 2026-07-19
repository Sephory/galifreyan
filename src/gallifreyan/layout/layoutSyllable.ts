import type { Consonant, Vowel } from '../types'
import {
  ConsonantGeometry,
  LayoutError,
  PLACE_TEMPLATES,
  buildConsonantAt,
  pickIntersectionPoint,
} from './consonantTemplates'
import { Vec } from './geom'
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

/**
 * Lay out one syllable circle: the vowel frame plus its consonants in
 * clockwise reading order from 12 o'clock (SPEC §3).
 */
export function layoutSyllable(
  consonants: Consonant[],
  vowel: Vowel,
  cx: number,
  cy: number,
  rng: Rng,
): SyllableUnit {
  const frame = buildVowelFrame(vowel, cx, cy, rng)
  const scene = emptyScene()
  mergeScenes(scene, frame.scene)

  const placements: ConsonantPlacement[] = []
  const n = consonants.length
  if (n > 0) {
    const span = 360 - START_WEDGE_DEG * 2
    const minGap = Math.min(30, span / (n + 1))
    const endDeg = 360 - START_WEDGE_DEG

    // Allowed angular interval per consonant: inner-region places are confined
    // to the sector the inner disc subtends from the outer center.
    const intervals = consonants.map((c) => allowedInterval(c, frame))

    // Backward feasibility pass: latest usable angle per consonant so that all
    // later consonants still fit in clockwise order.
    const latest: number[] = new Array(n)
    let upper = endDeg
    for (let i = n - 1; i >= 0; i--) {
      latest[i] = Math.min(upper, intervals[i][1])
      if (latest[i] < Math.max(START_WEDGE_DEG, intervals[i][0])) {
        throw new LayoutError(
          `No clockwise ordering fits /${consonants.map((c) => c.ipa).join('')}/ on vowel /${vowel.ipa}/`,
        )
      }
      upper = latest[i] - minGap
    }

    let cursor = START_WEDGE_DEG
    consonants.forEach((consonant, i) => {
      const lo = Math.max(cursor, intervals[i][0])
      const hi = latest[i]
      const ideal = START_WEDGE_DEG + ((i + 0.5) * span) / n
      const jitter = (rng() - 0.5) * Math.min(16, span / n / 3)
      const target = Math.min(Math.max(ideal + jitter, lo), hi)

      const result = placeConsonant(consonant, lo, target, hi, frame, rng)
      if (!result) {
        throw new LayoutError(
          `Cannot place /${consonant.ipa}/ (${consonant.place}) between ` +
            `${Math.round(lo)}° and ${Math.round(hi)}° for vowel /${vowel.ipa}/`,
        )
      }
      placements.push({ consonant, geometry: result.geometry, clockDeg: result.clockDeg })
      addConsonantScene(scene, consonant, result.geometry, rng)
      cursor = result.clockDeg + minGap
    })
  }

  return { frame, placements, scene }
}

/** Clockwise-degree interval where this consonant's intersection can exist. */
function allowedInterval(consonant: Consonant, frame: VowelFrame): [number, number] {
  const endDeg = 360 - START_WEDGE_DEG
  if (PLACE_TEMPLATES[consonant.place].intersection === 'ring') {
    return [START_WEDGE_DEG, endDeg]
  }
  const dx = frame.inner.cx - frame.outer.cx
  const dy = frame.inner.cy - frame.outer.cy
  const d = Math.hypot(dx, dy)
  if (d <= frame.inner.r - 8) return [START_WEDGE_DEG, endDeg]
  const half = (Math.asin(Math.min(1, (frame.inner.r - 8) / d)) * 180) / Math.PI
  const centerClock = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360
  return [
    Math.max(START_WEDGE_DEG, centerClock - half),
    Math.min(endDeg, centerClock + half),
  ]
}

function placeConsonant(
  consonant: Consonant,
  minDeg: number,
  idealDeg: number,
  maxDeg: number,
  frame: VowelFrame,
  rng: Rng,
): { geometry: ConsonantGeometry; clockDeg: number } | null {
  // The reading-order constraint is only the [minDeg, maxDeg] window; the
  // ideal angle is aesthetic. Try candidates nearest the ideal first so even
  // narrow feasible sectors anywhere in the window are found.
  const candidates: number[] = []
  for (let deg = minDeg; deg <= maxDeg; deg += ANGLE_STEP_DEG) candidates.push(deg)
  candidates.sort((a, b) => Math.abs(a - idealDeg) - Math.abs(b - idealDeg))

  for (const deg of candidates) {
    const clock = (deg * Math.PI) / 180
    for (let attempt = 0; attempt < 6; attempt++) {
      const P: Vec | null = pickIntersectionPoint(consonant.place, clock, frame, rng)
      if (!P) break // infeasible radius at this angle; try the next angle
      const geometry = buildConsonantAt(consonant.place, P, frame, rng)
      if (!geometry) continue
      if (validateConsonant(consonant.place, geometry, frame).length === 0) {
        return { geometry, clockDeg: deg }
      }
    }
  }
  return null
}

function addConsonantScene(
  scene: Scene,
  consonant: Consonant,
  geometry: ConsonantGeometry,
  rng: Rng,
): void {
  for (const line of geometry.lines) {
    scene.strokes.push({ kind: 'line', ...line })
  }
  addConsonantMarks(scene, consonant, geometry, rng)
}

export { PLACE_TEMPLATES }
