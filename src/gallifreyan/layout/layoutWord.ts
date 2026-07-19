import type { Word } from '../types'
import { Circle, Segment, segmentPointDistance } from './geom'
import { SyllableUnit, layoutSyllable } from './layoutSyllable'
import { Rng, hashString, makeRng } from './rng'
import type { Scene, StrokeNode } from './sceneTypes'
import { OUTER_R } from './vowelFrame'

/** Center-to-center spacing of chained syllable circles (overlap ≈ 0.4R). */
const CHAIN_SPACING = OUTER_R * 1.62

export interface WordLayout {
  units: SyllableUnit[]
  /** one scene per syllable circle, in reading order (first = unobstructed) */
  layers: Scene[]
  /** outer discs per unit, used for chain-overlap erasing */
  discs: Circle[]
  /** true when the start indicator was placed */
  startIndicator: boolean
}

export interface LayoutWordOptions {
  seed?: number
  startIndicator?: boolean
}

/**
 * Lay out a whole word (SPEC §2, §3, §5.5): each syllable is one circle; a
 * diphthong syllable splits into two chained circles (onset consonants with
 * the first vowel, coda with the second). Circles chain left to right with
 * the first unobstructed.
 */
export function layoutWord(word: Word, opts: LayoutWordOptions = {}): WordLayout {
  const ipa = word.syllables
    .map((s) =>
      [...s.onset, ...s.nucleus, ...s.coda].map((p) => p.ipa).join(''),
    )
    .join('.')
  const rng = makeRng(opts.seed ?? hashString(ipa))

  // Expand diphthong syllables into two render units (SPEC §5.5).
  const unitSpecs: Array<{ consonants: Word['syllables'][0]['onset']; vowel: Word['syllables'][0]['nucleus'][0] }> = []
  for (const syllable of word.syllables) {
    if (syllable.nucleus.length === 2) {
      unitSpecs.push({ consonants: syllable.onset, vowel: syllable.nucleus[0] })
      unitSpecs.push({ consonants: syllable.coda, vowel: syllable.nucleus[1] })
    } else {
      unitSpecs.push({
        consonants: [...syllable.onset, ...syllable.coda],
        vowel: syllable.nucleus[0],
      })
    }
  }

  const units: SyllableUnit[] = []
  const layers: Scene[] = []
  const discs: Circle[] = []
  let tickReserved = opts.startIndicator !== false
  unitSpecs.forEach((spec, i) => {
    const cx = i * CHAIN_SPACING
    let unit: SyllableUnit
    if (i === 0 && tickReserved) {
      try {
        unit = layoutSyllable(spec.consonants, spec.vowel, cx, 0, rng, { reserveTick: true })
      } catch {
        // The indicator is optional (SPEC §3): a first syllable too dense to
        // keep the tick zone clear renders without it rather than failing.
        tickReserved = false
        unit = layoutSyllable(spec.consonants, spec.vowel, cx, 0, rng)
      }
    } else {
      unit = layoutSyllable(spec.consonants, spec.vowel, cx, 0, rng)
    }
    units.push(unit)
    layers.push(unit.scene)
    discs.push(unit.frame.outer)
  })

  let startIndicator = false
  if (tickReserved) {
    startIndicator = addStartIndicator(layers[0], discs[0], rng)
  }

  return { units, layers, discs, startIndicator }
}

/**
 * SPEC §3: optional start-angle indicator — a short line from the outer edge
 * toward the center at exactly 12 o'clock, touching no other line or circle.
 * The angle is never nudged; the line only shortens. Returns false if even
 * the shortest tick cannot fit.
 */
function addStartIndicator(layer: Scene, outer: Circle, _rng: Rng): boolean {
  const gap = 6
  const x = outer.cx
  const outerY = outer.cy - outer.r
  for (let length = 16; length >= 8; length -= 2) {
    const candidate: Segment = { x1: x, y1: outerY, x2: x, y2: outerY + length }
    if (isIsolated(candidate, layer, outer, gap)) {
      layer.strokes.push({ kind: 'line', ...candidate })
      return true
    }
  }
  return false
}

function isIsolated(
  candidate: Segment,
  layer: Scene,
  outer: Circle,
  gap: number,
): boolean {
  const samples = 6
  for (let i = 0; i <= samples; i++) {
    const p = {
      x: candidate.x1 + ((candidate.x2 - candidate.x1) * i) / samples,
      y: candidate.y1 + ((candidate.y2 - candidate.y1) * i) / samples,
    }
    for (const s of layer.strokes) {
      // The indicator hangs off the outer circle by design — skip it.
      if (s.kind === 'circle' && s.cx === outer.cx && s.cy === outer.cy && s.r === outer.r) {
        continue
      }
      if (distanceToStroke(s, p) < gap) return false
    }
    for (const m of layer.marks) {
      if (Math.hypot(m.cx - p.x, m.cy - p.y) - m.r < gap) return false
    }
    for (const f of layer.fills) {
      // A filled outer circle (close vowels) is the edge the indicator hangs
      // from — skip it; the renderer windows the tick through the fill.
      if (f.cx === outer.cx && f.cy === outer.cy && f.r === outer.r) continue
      if (Math.hypot(f.cx - p.x, f.cy - p.y) - f.r < gap) return false
    }
  }
  return true
}

function distanceToStroke(s: StrokeNode, p: { x: number; y: number }): number {
  if (s.kind === 'line') {
    return segmentPointDistance(s, p)
  }
  // circle or arc: distance to the circle's path (treat arcs as full circles —
  // conservative for isolation checking)
  const d = Math.hypot(s.cx - p.x, s.cy - p.y)
  return Math.abs(d - s.r)
}
