import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CONSONANTS } from '../src/gallifreyan/ipa/consonants'
import { VOWELS } from '../src/gallifreyan/ipa/vowels'
import { layoutSyllable } from '../src/gallifreyan/layout/layoutSyllable'
import { hashString, makeRng } from '../src/gallifreyan/layout/rng'
import { buildVowelFrame } from '../src/gallifreyan/layout/vowelFrame'
import { sceneToSvg } from '../src/gallifreyan/render/toSvgString'

describe('vowel frame rendering', () => {
  it('renders every vowel to a non-empty SVG and dumps dev artifacts', () => {
    const outDir = '/tmp/gallifreyan-gallery'
    mkdirSync(outDir, { recursive: true })
    for (const [ipa, vowel] of VOWELS) {
      const rng = makeRng(hashString(ipa))
      // Vowel-only syllable: the frame plus its third circle / rounding dots.
      const unit = layoutSyllable([], vowel, 0, 0, rng)
      const svg = sceneToSvg(unit.scene, { idPrefix: 'v' })
      expect(svg).toContain('<svg')
      expect(svg).toContain('circle')
      // Windows model sanity: filled rows must produce a fill disc
      if (['close', 'nearClose'].includes(vowel.height)) {
        expect(unit.scene.fills.length).toBeGreaterThan(0)
      }
      // SPEC §5.3: third-circle rows must actually carry the third circle.
      if (['nearClose', 'closeMid', 'openMid', 'nearOpen'].includes(vowel.height)) {
        expect(unit.frame.third, `${ipa} third circle`).toBeDefined()
      }
      writeFileSync(`${outDir}/${vowel.height}-${vowel.backness}${vowel.rounded ? '-r' : ''}.svg`, svg)
    }
  })

  it('renders every consonant as a Cə syllable and dumps dev artifacts', () => {
    const outDir = '/tmp/gallifreyan-gallery-consonants'
    mkdirSync(outDir, { recursive: true })
    const schwa = VOWELS.get('ə')!
    for (const [ipa, consonant] of CONSONANTS) {
      if (ipa === 'g') continue // duplicate of ɡ
      const rng = makeRng(hashString(ipa))
      const unit = layoutSyllable([consonant], schwa, 0, 0, rng)
      const svg = sceneToSvg(unit.scene, { idPrefix: 'c' })
      expect(svg).toContain('<svg')
      const name = `${consonant.place}-${consonant.manner}${consonant.voiced ? '' : '-vl'}`
      writeFileSync(`${outDir}/${name}.svg`, svg)
    }
  })

  it('is deterministic for the same seed', () => {
    const vowel = VOWELS.get('æ')!
    const a = buildVowelFrame(vowel, 0, 0, makeRng(42))
    const b = buildVowelFrame(vowel, 0, 0, makeRng(42))
    expect(a).toEqual(b)
  })
})
