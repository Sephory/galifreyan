import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { VOWELS } from '../src/gallifreyan/ipa/vowels'
import { hashString, makeRng } from '../src/gallifreyan/layout/rng'
import { buildVowelFrame } from '../src/gallifreyan/layout/vowelFrame'
import { sceneToSvg } from '../src/gallifreyan/render/toSvgString'

describe('vowel frame rendering', () => {
  it('renders every vowel to a non-empty SVG and dumps dev artifacts', () => {
    const outDir = '/tmp/gallifreyan-gallery'
    mkdirSync(outDir, { recursive: true })
    for (const [ipa, vowel] of VOWELS) {
      const rng = makeRng(hashString(ipa))
      const frame = buildVowelFrame(vowel, 0, 0, rng)
      const svg = sceneToSvg(frame.scene, { idPrefix: 'v' })
      expect(svg).toContain('<svg')
      expect(svg).toContain('circle')
      // Windows model sanity: filled rows must produce a fill disc
      if (['close', 'nearClose'].includes(vowel.height)) {
        expect(frame.scene.fills.length).toBeGreaterThan(0)
      }
      writeFileSync(`${outDir}/${vowel.height}-${vowel.backness}${vowel.rounded ? '-r' : ''}.svg`, svg)
    }
  })

  it('is deterministic for the same seed', () => {
    const vowel = VOWELS.get('æ')!
    const a = buildVowelFrame(vowel, 0, 0, makeRng(42))
    const b = buildVowelFrame(vowel, 0, 0, makeRng(42))
    expect(a).toEqual(b)
  })
})
