import type { Consonant, Vowel, Word } from '../types'
import { Circle, Segment, segmentPointDistance } from './geom'
import { LayoutError } from './consonantTemplates'
import { SyllableUnit, layoutSyllable } from './layoutSyllable'
import { Rng, hashString, makeRng } from './rng'
import type { Scene, StrokeNode } from './sceneTypes'
import { OUTER_R } from './vowelFrame'

/** Center-to-center spacing of chained syllable circles (overlap ≈ 0.4R). */
const CHAIN_SPACING = OUTER_R * 1.62

/** A split diphthong's two circles, by layer index (SPEC §5.5). */
export interface DiphthongLink {
  /** layer index of the circle carrying the second vowel quality */
  layer: number
  /** layer index of its left partner (the first vowel quality) */
  partner: number
}

export interface WordLayout {
  units: SyllableUnit[]
  /** one scene per syllable circle, in reading order (first = unobstructed) */
  layers: Scene[]
  /** outer discs per unit, used for chain-overlap erasing */
  discs: Circle[]
  /** true when the start indicator was placed */
  startIndicator: boolean
  /** diphthong circle pairs, so the renderer can complete their borders */
  diphthongLinks: DiphthongLink[]
}

export interface LayoutWordOptions {
  seed?: number
  /** draw the optional start-angle indicator (SPEC §3); off by default */
  startIndicator?: boolean
}

/**
 * Lay out a whole word (SPEC §2, §3, §5.5): each syllable is one circle; a
 * diphthong syllable splits into two chained circles (onset consonants with
 * the first vowel, coda with the second). Circles chain left to right with
 * the first unobstructed.
 */
/** A render unit's consonants, split by end so the fallback knows their origin. */
interface UnitSpec {
  onset: Consonant[]
  coda: Consonant[]
  vowel: Vowel
  /** set on the two specs a diphthong splits into (SPEC §5.5) */
  diph?: { group: number; side: 'left' | 'right' }
}

/**
 * How many whole-word seeds to try before resorting to empty syllables. A
 * dense syllable that won't pack on one circle for one seed usually fits on
 * another (e.g. /wɔlts/ packs for ~5 seeds in 6), so re-rolling the word a few
 * times almost always avoids peeling. Empty syllables are the last resort,
 * taken only when every seed leaves some syllable unpackable.
 */
const WORD_SEED_ATTEMPTS = 4

const cxAt = (i: number) => i * CHAIN_SPACING

export function layoutWord(word: Word, opts: LayoutWordOptions = {}): WordLayout {
  const ipa = word.syllables
    .map((s) =>
      [...s.onset, ...s.nucleus, ...s.coda].map((p) => p.ipa).join(''),
    )
    .join('.')
  const baseSeed = opts.seed ?? hashString(ipa)

  // Expand diphthong syllables into two render units (SPEC §5.5). Onset and
  // coda are tracked separately so the empty-syllable fallback knows which end
  // a peeled consonant came from.
  const unitSpecs: UnitSpec[] = []
  let diphGroup = 0
  for (const syllable of word.syllables) {
    if (syllable.nucleus.length === 2) {
      const group = diphGroup++
      unitSpecs.push({ onset: syllable.onset, coda: [], vowel: syllable.nucleus[0], diph: { group, side: 'left' } })
      unitSpecs.push({ onset: [], coda: syllable.coda, vowel: syllable.nucleus[1], diph: { group, side: 'right' } })
    } else {
      unitSpecs.push({ onset: syllable.onset, coda: syllable.coda, vowel: syllable.nucleus[0] })
    }
  }

  const wantTick = opts.startIndicator === true

  // Try several seeds packing every syllable on its own circle. Attempt 0 uses
  // the base seed, so words that already fit render identically to before.
  for (let attempt = 0; attempt < WORD_SEED_ATTEMPTS; attempt++) {
    const seed = attempt === 0 ? baseSeed : hashString(`${baseSeed}:${attempt}`)
    const layout = layoutAllUnits(unitSpecs, makeRng(seed), wantTick, false)
    if (layout) return layout
  }

  // Every seed left at least one syllable unpackable — lay the word out once
  // more with the empty-syllable fallback enabled, on the base seed so the
  // result stays deterministic.
  return layoutAllUnits(unitSpecs, makeRng(baseSeed), wantTick, true)!
}

/**
 * Lay out every unit spec left to right on one shared rng. With `allowPeel`
 * off, a syllable that won't fit on a single circle aborts the whole attempt
 * (returns null) so the caller can try another seed. With it on, such a
 * syllable falls back to empty syllables (`peelSyllable`) and the layout always
 * completes.
 */
function layoutAllUnits(
  unitSpecs: UnitSpec[],
  rng: Rng,
  wantStartIndicator: boolean,
  allowPeel: boolean,
): WordLayout | null {
  const units: SyllableUnit[] = []
  const layers: Scene[] = []
  const discs: Circle[] = []
  let tickReserved = wantStartIndicator
  const place = (unit: SyllableUnit) => {
    units.push(unit)
    layers.push(unit.scene)
    discs.push(unit.frame.outer)
  }

  for (const spec of unitSpecs) {
    const consonants = [...spec.onset, ...spec.coda]
    const idx = units.length

    // Fast path: the whole syllable on one circle. The start indicator (first
    // circle only) is optional (SPEC §3) — a first syllable too dense to keep
    // its zone clear renders without it rather than failing.
    const wantTick = tickReserved && idx === 0
    let unit: SyllableUnit | null = tryLayout(
      () => layoutSyllable(consonants, spec.vowel, cxAt(idx), 0, rng, wantTick ? { reserveTick: true } : {}),
    )
    if (!unit && wantTick) {
      tickReserved = false
      unit = tryLayout(() => layoutSyllable(consonants, spec.vowel, cxAt(idx), 0, rng))
    }
    if (unit) {
      if (spec.diph) unit.diph = spec.diph
      place(unit)
      continue
    }

    // The syllable can't be built on one circle. Unless peeling is allowed,
    // abort so the caller can re-seed the whole word.
    if (!allowPeel) return null
    tickReserved = tickReserved && idx > 0 // a peeled first syllable drops the tick
    peelSyllable(spec, idx, rng).forEach(place)
  }

  let startIndicator = false
  if (tickReserved) {
    startIndicator = addStartIndicator(layers[0], discs[0], rng)
  }

  return { units, layers, discs, startIndicator, diphthongLinks: diphthongLinks(units) }
}

/**
 * Pair up the two circles of each split diphthong by their shared group id,
 * mapping to layer indices (== unit indices, since layers are pushed per unit).
 */
function diphthongLinks(units: SyllableUnit[]): DiphthongLink[] {
  const links: DiphthongLink[] = []
  units.forEach((unit, layer) => {
    if (unit.diph?.side !== 'right') return
    const partner = units.findIndex((u) => u.diph?.group === unit.diph!.group && u.diph.side === 'left')
    if (partner >= 0) links.push({ layer, partner })
  })
  return links
}

/** Run a layout attempt, returning null on a (recoverable) LayoutError. */
function tryLayout(fn: () => SyllableUnit): SyllableUnit | null {
  try {
    return fn()
  } catch (e) {
    if (e instanceof LayoutError) return null
    throw e
  }
}

/**
 * Fallback for a syllable that can't be built on one circle: peel consonants
 * from the edges into adjacent vowel-less "empty" syllables (both circles
 * filled). A prefix of the onset moves into an empty circle inserted BEFORE
 * the syllable; a suffix of the coda into one AFTER. Returns the resulting
 * units in reading order, starting at chain index `base`.
 *
 * The search tries the fewest moves first and, at equal counts, peels the coda
 * (back) before the onset (front). Peeling everything leaves a bare vowel,
 * which always lays out, so this terminates as long as the small peeled
 * clusters themselves fit an empty circle.
 */
export function peelSyllable(
  spec: UnitSpec,
  base: number,
  rng: Rng,
): SyllableUnit[] {
  const { onset, coda, vowel } = spec
  const total = onset.length + coda.length
  let lastError: LayoutError | null = null
  for (let moved = 1; moved <= total; moved++) {
    const bMax = Math.min(moved, coda.length)
    const bMin = Math.max(0, moved - onset.length)
    for (let b = bMax; b >= bMin; b--) {
      const a = moved - b // consonants taken from the front of the onset
      const before = onset.slice(0, a)
      const mainCons = [...onset.slice(a), ...coda.slice(0, coda.length - b)]
      const after = coda.slice(coda.length - b)
      const mainIdx = base + (a > 0 ? 1 : 0)
      try {
        const out: SyllableUnit[] = []
        if (a > 0) out.push(layoutSyllable(before, null, base * CHAIN_SPACING, 0, rng))
        const main = layoutSyllable(mainCons, vowel, mainIdx * CHAIN_SPACING, 0, rng)
        if (spec.diph) main.diph = spec.diph // the vowel-bearing circle keeps the pairing
        out.push(main)
        if (b > 0) out.push(layoutSyllable(after, null, (mainIdx + 1) * CHAIN_SPACING, 0, rng))
        return out
      } catch (e) {
        if (!(e instanceof LayoutError)) throw e
        lastError = e
      }
    }
  }
  throw (
    lastError ?? new LayoutError('Syllable could not be laid out, even with an empty-syllable fallback')
  )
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
      layer.strokes.push({ kind: 'line', ...candidate, tag: 'tick' })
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
