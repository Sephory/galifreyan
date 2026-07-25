import { describe, expect, it } from 'vitest'
import { VOWELS } from '../src/gallifreyan/ipa/vowels'
import { LINE_CLEARANCE, discClearance, lineNearMiss } from '../src/gallifreyan/layout/clearance'
import {
  Segment,
  segmentDiscDistance,
  segmentSegmentDistance,
  trimSegment,
} from '../src/gallifreyan/layout/geom'
import { makeRng } from '../src/gallifreyan/layout/rng'
import { emptyScene } from '../src/gallifreyan/layout/sceneTypes'
import { buildVowelFrame } from '../src/gallifreyan/layout/vowelFrame'

const seg = (x1: number, y1: number, x2: number, y2: number): Segment => ({ x1, y1, x2, y2 })

describe('geometry utilities', () => {
  it('segmentSegmentDistance is 0 for crossing segments', () => {
    expect(segmentSegmentDistance(seg(-10, 0, 10, 0), seg(0, -10, 0, 10))).toBe(0)
  })

  it('segmentSegmentDistance measures the closest gap otherwise', () => {
    expect(segmentSegmentDistance(seg(0, 0, 10, 0), seg(0, 5, 10, 5))).toBeCloseTo(5)
    expect(segmentSegmentDistance(seg(0, 0, 10, 0), seg(13, 4, 20, 4))).toBeCloseTo(5)
  })

  it('segmentDiscDistance is 0 when the segment enters the disc', () => {
    expect(segmentDiscDistance(seg(-10, 0, 10, 0), { cx: 0, cy: 3, r: 5 })).toBe(0)
    expect(segmentDiscDistance(seg(-10, 10, 10, 10), { cx: 0, cy: 0, r: 5 })).toBeCloseTo(5)
  })

  it('trimSegment shrinks both ends and nulls out short segments', () => {
    expect(trimSegment(seg(0, 0, 10, 0), 2)).toEqual(seg(2, 0, 8, 0))
    expect(trimSegment(seg(0, 0, 3, 0), 2)).toBeNull()
  })

  it('lineNearMiss ignores adjacency at segment ends', () => {
    // Two lines terminating at nearly the same point: legitimate adjacency.
    expect(lineNearMiss(seg(0, 0, 50, 0), [seg(0, 2, 50, 60)])).toBe(false)
    // Parallel lines closer than the clearance along their middles: near miss.
    expect(lineNearMiss(seg(0, 0, 50, 0), [seg(0, 3, 50, 3)])).toBe(true)
    // True crossings are not near misses (they are phantom intersections,
    // rejected elsewhere).
    expect(lineNearMiss(seg(0, 0, 50, 0), [seg(25, -10, 25, 10)])).toBe(false)
  })

  it('discClearance sees strokes, marks, fills, and holes', () => {
    const scene = emptyScene()
    scene.strokes.push({ kind: 'line', x1: -50, y1: 20, x2: 50, y2: 20 })
    scene.marks.push({ kind: 'dot', cx: 30, cy: 0, r: 3 })
    expect(discClearance(scene, { cx: 0, cy: 0, r: 5 })).toBeCloseTo(15)
    expect(discClearance(scene, { cx: 30, cy: 10, r: 2 })).toBeCloseTo(5)
    // Ignored host segments and coincident discs are skipped.
    expect(
      discClearance(scene, { cx: 0, cy: 20, r: 5 }, { segments: [seg(-50, 20, 50, 20)] }),
    ).toBeGreaterThan(15)
    expect(
      discClearance(scene, { cx: 30, cy: 0, r: 3 }, { discs: [{ cx: 30, cy: 0, r: 3 }] }),
    ).toBeGreaterThan(10)
  })

  it(`line near-miss clearance default is ${LINE_CLEARANCE}`, () => {
    expect(lineNearMiss(seg(0, 0, 50, 0), [seg(0, LINE_CLEARANCE + 1, 50, LINE_CLEARANCE + 1)])).toBe(false)
  })
})

describe('inner circle direction distribution', () => {
  it('covers all four quadrants over many seeds (no bottom bias)', () => {
    const vowel = VOWELS.get('ə')!
    const quadrants = new Set<number>()
    for (let s = 1; s <= 200; s++) {
      const frame = buildVowelFrame(vowel, 0, 0, makeRng(s))
      const angle = Math.atan2(frame.inner.cy, frame.inner.cx)
      quadrants.add(Math.floor(((angle + Math.PI) / (Math.PI / 2)) % 4))
    }
    expect(quadrants.size).toBe(4)
  })
})
