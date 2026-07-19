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

    // Backward pass: latest usable angle per consonant so all later ones fit.
    const latest: number[] = new Array(n)
    let upper = endDeg
    for (let i = n - 1; i >= 0; i--) {
      const options = feasible[i].filter((d) => d <= upper)
      if (options.length === 0) {
        throw new LayoutError(
          `No clockwise ordering fits /${consonants.map((c) => c.ipa).join('')}/ on vowel /${vowel.ipa}/`,
        )
      }
      latest[i] = options[options.length - 1]
      upper = latest[i] - minGap
    }

    let cursor = START_WEDGE_DEG
    consonants.forEach((consonant, i) => {
      const ideal = START_WEDGE_DEG + ((i + 0.5) * span) / n
      const jitter = (rng() - 0.5) * Math.min(16, span / n / 3)
      const target = ideal + jitter
      const candidates = feasible[i]
        .filter((d) => d >= cursor && d <= latest[i])
        .sort((a, b) => Math.abs(a - target) - Math.abs(b - target))

      const result = placeConsonant(consonant, candidates, frame, rng)
      if (!result) {
        throw new LayoutError(
          `Cannot place /${consonant.ipa}/ (${consonant.place}) between ` +
            `${Math.round(cursor)}° and ${Math.round(latest[i])}° for vowel /${vowel.ipa}/`,
        )
      }
      placements.push({ consonant, geometry: result.geometry, clockDeg: result.clockDeg })
      addConsonantScene(scene, consonant, result.geometry, rng)
      cursor = result.clockDeg + minGap
    })
  }

  return { frame, placements, scene }
}

function placeConsonant(
  consonant: Consonant,
  candidates: number[],
  frame: VowelFrame,
  rng: Rng,
): { geometry: ConsonantGeometry; clockDeg: number } | null {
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
