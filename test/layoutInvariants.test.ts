import { describe, expect, it } from 'vitest'
import { tokenizeIpa } from '../src/gallifreyan/ipa/tokenize'
import {
  END_TRIM,
  LINE_CLEARANCE,
  discClearance,
} from '../src/gallifreyan/layout/clearance'
import {
  clockAngle,
  segmentIntersection,
  segmentSegmentDistance,
  trimSegment,
} from '../src/gallifreyan/layout/geom'
import { layoutWord, peelSyllable } from '../src/gallifreyan/layout/layoutWord'
import { hashString, makeRng } from '../src/gallifreyan/layout/rng'
import { INNER_R, OUTER_R } from '../src/gallifreyan/layout/vowelFrame'
import { validateConsonant } from '../src/gallifreyan/layout/validate'
import { renderLayers } from '../src/gallifreyan/render/toSvgString'

const WORDS = ['kəm.pæn.jən', 'ɡæl.ɪ.fɹeɪ', 'ə.baʊt', 'stɹɛŋθs', 'ˈdɒk.tə', 'spɹɪŋz']

/** Words expected to lay out without exhausting the strict rigor tiers.
 * (Adversarial 5+-consonant clusters like /spɹɪŋz/ or /stɹɛŋθs/ are excluded
 * — they legitimately fall through to the permissive tier.) */
const CLEAN_WORDS = [
  'kəm.pæn.jən',
  'ɡæl.ɪ.fɹeɪ',
  'ə.baʊt',
  'ˈdɒk.tə',
  'plæn.tɪd',
  'θɪŋk',
  'spɪn',
  'muːn',
]

describe('layoutWord invariants', () => {
  for (const ipa of WORDS) {
    it(`${ipa}: units, order, validity, determinism`, () => {
      const word = tokenizeIpa(ipa)
      const layout = layoutWord(word)

      // Diphthong syllables expand into two units.
      const expectedUnits = word.syllables.reduce(
        (acc, s) => acc + (s.nucleus.length === 2 ? 2 : 1),
        0,
      )
      expect(layout.units).toHaveLength(expectedUnits)
      expect(layout.layers).toHaveLength(expectedUnits)
      expect(layout.discs).toHaveLength(expectedUnits)

      for (const unit of layout.units) {
        // Clockwise reading order of intersections (SPEC §3).
        for (let i = 1; i < unit.placements.length; i++) {
          expect(unit.placements[i].clockDeg).toBeGreaterThan(
            unit.placements[i - 1].clockDeg,
          )
        }
        // Every placement satisfies its place-row invariants.
        for (const p of unit.placements) {
          expect(validateConsonant(p.consonant.place, p.geometry, unit.frame)).toEqual([])
        }
        // Stored clock angles match actual intersection geometry.
        for (const p of unit.placements) {
          const actual = (clockAngle(unit.frame.outer, p.geometry.intersection) * 180) / Math.PI
          const diff = Math.min(Math.abs(actual - p.clockDeg), 360 - Math.abs(actual - p.clockDeg))
          expect(diff).toBeLessThan(25)
        }
        // SPEC §4.1: every intersection is a consonant — lines of different
        // consonants must not cross, so the intersection count equals the
        // consonant count exactly. Shared lines are deduped by reference.
        const allLines = [...new Set(unit.placements.flatMap((p) => p.geometry.lines))]
        let crossings = 0
        for (let a = 0; a < allLines.length; a++) {
          for (let b = a + 1; b < allLines.length; b++) {
            if (segmentIntersection(allLines[a], allLines[b])) crossings++
          }
        }
        expect(crossings, `${ipa}: intersections ≠ consonants`).toBe(unit.placements.length)
      }

      // Chain runs left to right with uniform spacing.
      for (let i = 1; i < layout.discs.length; i++) {
        expect(layout.discs[i].cx).toBeGreaterThan(layout.discs[i - 1].cx)
        expect(layout.discs[i].cy).toBe(layout.discs[i - 1].cy)
      }

      // Deterministic: same input → identical layout.
      const again = layoutWord(tokenizeIpa(ipa))
      expect(again).toEqual(layout)

      // Renders to SVG.
      const svg = renderLayers(layout.layers, layout.discs, { idPrefix: 'w' })
      expect(svg).toContain('<svg')
      // Dense adversarial words (stɹɛŋθs, spɹɪŋz) legitimately take seconds.
    }, 30000)
  }

  it('places the start indicator at 12 o\'clock of the first circle when enabled', () => {
    const layout = layoutWord(tokenizeIpa('kəm.pæn.jən'), { startIndicator: true })
    expect(layout.startIndicator).toBe(true)
    const first = layout.layers[0]
    const tick = first.strokes.find(
      (s) => s.kind === 'line' && s.x1 === s.x2 && s.y1 === layout.discs[0].cy - layout.discs[0].r,
    )
    expect(tick).toBeDefined()
  })

  it('omits the start indicator by default', () => {
    const layout = layoutWord(tokenizeIpa('kəm.pæn.jən'))
    expect(layout.startIndicator).toBe(false)
    const first = layout.layers[0]
    const tick = first.strokes.find(
      (s) => s.kind === 'line' && s.x1 === s.x2 && s.y1 === layout.discs[0].cy - layout.discs[0].r,
    )
    expect(tick).toBeUndefined()
  })

  for (const ipa of CLEAN_WORDS) {
    it(`${ipa}: marks and lines keep their clearances`, () => {
      const layout = layoutWord(tokenizeIpa(ipa))
      for (const unit of layout.units) {
        // Quality regression guard: these words must not need the final
        // anything-goes rigor tier.
        expect(unit.rigor, `${ipa}: rigor tier`).toBeLessThanOrEqual(1)

        // Every mark clears unrelated ink (soft floor 1, minus epsilon).
        for (const mark of unit.markPlacements) {
          for (const circle of mark.circles) {
            const clearance = discClearance(unit.scene, circle, {
              segments: mark.hostSegments,
              discs: mark.circles,
            })
            expect(clearance, `${ipa}: mark at ${circle.cx},${circle.cy}`).toBeGreaterThanOrEqual(0.9)
          }
        }

        // The third circle straddles the inner boundary but clears the rest.
        if (unit.frame.third) {
          const clearance = discClearance(unit.scene, unit.frame.third, {
            discs: [unit.frame.third, unit.frame.inner, unit.frame.outer],
          })
          expect(clearance, `${ipa}: third circle`).toBeGreaterThanOrEqual(0.9)
        }

        // Non-crossing lines keep near-miss spacing away from their ends.
        const segs = [...new Set(unit.placements.flatMap((p) => p.geometry.lines))]
        const minGap = unit.rigor === 0 ? LINE_CLEARANCE - 0.01 : 1.99
        for (let a = 0; a < segs.length; a++) {
          for (let b = a + 1; b < segs.length; b++) {
            if (segmentIntersection(segs[a], segs[b])) continue
            const ta = trimSegment(segs[a], END_TRIM)
            const tb = trimSegment(segs[b], END_TRIM)
            if (!ta || !tb) continue
            expect(
              segmentSegmentDistance(ta, tb),
              `${ipa}: near-miss between lines`,
            ).toBeGreaterThanOrEqual(minGap)
          }
        }
      }
    })
  }
})

describe('empty-syllable fallback', () => {
  // /wɔlts/ is one syllable with a 3-consonant coda (/l t s/) plus onset /w/.
  // Its default seed can't pack all four on one circle, but most other seeds
  // can — so the whole-word seed retry finds a fit rather than peeling, and the
  // word stays a single circle. Empty syllables are the last resort.
  it('re-seeds waltz /wɔlts/ onto one circle instead of peeling', () => {
    const layout = layoutWord(tokenizeIpa('wɔlts'))
    expect(layout.units).toHaveLength(1)
    expect(layout.units[0].placements.map((p) => p.consonant.ipa)).toEqual(['w', 'l', 't', 's'])
    // Deterministic across calls.
    expect(layoutWord(tokenizeIpa('wɔlts'))).toEqual(layout)
  }, 30000)

  // When every seed fails, peelSyllable is the fallback: it moves edge
  // consonants into vowel-less empty syllables. Exercised directly so the test
  // doesn't depend on finding a word that fails all seeds.
  it('peelSyllable moves the coda-back /s/ into a trailing empty syllable', () => {
    const [syllable] = tokenizeIpa('wɔlts').syllables
    const spec = { onset: syllable.onset, coda: syllable.coda, vowel: syllable.nucleus[0] }
    const units = peelSyllable(spec, 0, makeRng(hashString('wɔlts')))

    expect(units).toHaveLength(2)
    const [main, empty] = units
    expect(main.placements.map((p) => p.consonant.ipa)).toEqual(['w', 'l', 't'])
    expect(empty.placements.map((p) => p.consonant.ipa)).toEqual(['s'])

    // The empty syllable carries no vowel marks. It renders as a solid outer
    // disc ("both circles filled") with the inner circle drawn as a negative
    // (white) ring so it stays identifiable — a glyph unlike any real vowel.
    expect(empty.frame.third).toBeUndefined()
    expect(
      empty.frame.scene.fills.some((f) => f.kind === 'disc' && Math.abs(f.r - OUTER_R) < 0.001),
    ).toBe(true)
    expect(
      empty.frame.scene.strokes.some(
        (s) => s.kind === 'circle' && s.negative === true && Math.abs(s.r - INNER_R) < 0.001,
      ),
    ).toBe(true)

    // Reads left to right: main first (unobstructed), empty after.
    expect(empty.frame.outer.cx).toBeGreaterThan(main.frame.outer.cx)
  })
})
