import { describe, expect, it } from 'vitest'
import { tokenizeIpa } from '../src/gallifreyan/ipa/tokenize'
import { clockAngle, segmentIntersection } from '../src/gallifreyan/layout/geom'
import { layoutWord } from '../src/gallifreyan/layout/layoutWord'
import { validateConsonant } from '../src/gallifreyan/layout/validate'
import { renderLayers } from '../src/gallifreyan/render/toSvgString'

const WORDS = ['kəm.pæn.jən', 'ɡæl.ɪ.fɹeɪ', 'ə.baʊt', 'stɹɛŋθs', 'ˈdɒk.tə']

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
    })
  }

  it('places the start indicator at 12 o\'clock of the first circle', () => {
    const layout = layoutWord(tokenizeIpa('kəm.pæn.jən'))
    expect(layout.startIndicator).toBe(true)
    const first = layout.layers[0]
    const tick = first.strokes.find(
      (s) => s.kind === 'line' && s.x1 === s.x2 && s.y1 === layout.discs[0].cy - layout.discs[0].r,
    )
    expect(tick).toBeDefined()
  })

  it('omits the start indicator when disabled', () => {
    const layout = layoutWord(tokenizeIpa('kəm.pæn.jən'), { startIndicator: false })
    expect(layout.startIndicator).toBe(false)
  })
})
