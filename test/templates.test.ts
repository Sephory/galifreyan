import { describe, expect, it } from 'vitest'
import { CONSONANTS } from '../src/gallifreyan/ipa/consonants'
import { VOWELS } from '../src/gallifreyan/ipa/vowels'
import {
  PLACE_TEMPLATES,
  buildConsonantAt,
  pickIntersectionPoint,
} from '../src/gallifreyan/layout/consonantTemplates'
import { clockAngle } from '../src/gallifreyan/layout/geom'
import { layoutSyllable } from '../src/gallifreyan/layout/layoutSyllable'
import { makeRng } from '../src/gallifreyan/layout/rng'
import { validateConsonant } from '../src/gallifreyan/layout/validate'
import { buildVowelFrame } from '../src/gallifreyan/layout/vowelFrame'
import type { Place } from '../src/gallifreyan/types'

const PLACES = Object.keys(PLACE_TEMPLATES) as Place[]
// One representative vowel per backness
const FRAME_VOWELS = ['e', 'ə', 'ɔ'] as const
// One representative consonant per place
const PLACE_EXEMPLARS: Record<Place, string> = {
  bilabial: 'p',
  labiodental: 'f',
  dental: 'θ',
  alveolar: 't',
  postalveolar: 'ʃ',
  retroflex: 'ʈ',
  palatal: 'c',
  velar: 'k',
  uvular: 'q',
  pharyngeal: 'ħ',
  glottal: 'ʔ',
}

describe('template construction invariants (direct sweep)', () => {
  for (const place of PLACES) {
    for (const vowelIpa of FRAME_VOWELS) {
      it(`${place} on a ${VOWELS.get(vowelIpa)!.backness} frame: every successful build validates`, () => {
        const vowel = VOWELS.get(vowelIpa)!
        let checked = 0
        for (let seed = 1; seed <= 25; seed++) {
          const rng = makeRng(seed)
          const frame = buildVowelFrame(vowel, 0, 0, rng)
          for (let deg = 24; deg <= 336; deg += 24) {
            const clock = (deg * Math.PI) / 180
            const P = pickIntersectionPoint(place, clock, frame, rng)
            if (!P) continue
            const geometry = buildConsonantAt(place, P, frame, rng)
            if (!geometry) continue
            const issues = validateConsonant(place, geometry, frame)
            expect(issues, `${place}/${vowelIpa} seed ${seed} @${deg}°: ${JSON.stringify(issues)}`).toEqual([])
            const actual = (clockAngle(frame.outer, geometry.intersection) * 180) / Math.PI
            const diff = Math.min(Math.abs(actual - deg), 360 - Math.abs(actual - deg))
            expect(diff, `${place}/${vowelIpa} clock drift`).toBeLessThan(25)
            checked++
          }
        }
        expect(checked, `${place}/${vowelIpa} never built anything`).toBeGreaterThan(0)
      })
    }
  }
})

describe('production placement (layoutSyllable) never fails', () => {
  for (const place of PLACES) {
    for (const vowelIpa of FRAME_VOWELS) {
      it(`single /${PLACE_EXEMPLARS[place]}/ (${place}) on /${vowelIpa}/ places for 25 seeds`, () => {
        const consonant = CONSONANTS.get(PLACE_EXEMPLARS[place])!
        const vowel = VOWELS.get(vowelIpa)!
        for (let seed = 1; seed <= 25; seed++) {
          const unit = layoutSyllable([consonant], vowel, 0, 0, makeRng(seed))
          expect(unit.placements).toHaveLength(1)
          const issues = validateConsonant(place, unit.placements[0].geometry, unit.frame)
          expect(issues, `seed ${seed}: ${JSON.stringify(issues)}`).toEqual([])
        }
      })
    }
  }

  it('multi-consonant syllables keep clockwise reading order', () => {
    // /kəm/, /pæn/, /jən/ plus a heavier cluster
    const cases: Array<[string[], string]> = [
      [['k', 'm'], 'ə'],
      [['p', 'n'], 'æ'],
      [['j', 'n'], 'ə'],
      [['s', 't', 'ɹ', 'ŋ'], 'ɔ'],
    ]
    for (const [consonantIpas, vowelIpa] of cases) {
      for (let seed = 1; seed <= 10; seed++) {
        const consonants = consonantIpas.map((s) => CONSONANTS.get(s)!)
        const unit = layoutSyllable(consonants, VOWELS.get(vowelIpa)!, 0, 0, makeRng(seed))
        expect(unit.placements).toHaveLength(consonants.length)
        for (let i = 1; i < unit.placements.length; i++) {
          expect(
            unit.placements[i].clockDeg,
            `${consonantIpas.join('')}${vowelIpa} seed ${seed}: order`,
          ).toBeGreaterThan(unit.placements[i - 1].clockDeg)
        }
        for (const p of unit.placements) {
          const issues = validateConsonant(p.consonant.place, p.geometry, unit.frame)
          expect(issues, `${p.consonant.ipa} seed ${seed}`).toEqual([])
        }
      }
    }
    // The /stɹŋɔ/ case is an adversarial cluster that is restart-hungry by
    // design; give it room beyond the default 5s.
  }, 30000)
})
