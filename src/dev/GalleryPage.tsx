import { CONSONANTS } from '../gallifreyan/ipa/consonants'
import { VOWELS } from '../gallifreyan/ipa/vowels'
import { layoutSyllable } from '../gallifreyan/layout/layoutSyllable'
import { buildVowelFrame } from '../gallifreyan/layout/vowelFrame'
import { hashString, makeRng } from '../gallifreyan/layout/rng'
import { sceneToSvg } from '../gallifreyan/render/toSvgString'

function VowelCell({ ipa }: { ipa: string }) {
  const vowel = VOWELS.get(ipa)!
  const rng = makeRng(hashString(ipa))
  const frame = buildVowelFrame(vowel, 0, 0, rng)
  const svg = sceneToSvg(frame.scene, { idPrefix: `v-${ipa}` })
  return (
    <figure style={{ margin: 0, textAlign: 'center' }}>
      <div
        style={{ width: 110, height: 110 }}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <figcaption style={{ fontSize: 18 }}>{ipa}</figcaption>
    </figure>
  )
}

function ConsonantCell({ ipa }: { ipa: string }) {
  const consonant = CONSONANTS.get(ipa)!
  const schwa = VOWELS.get('ə')!
  const rng = makeRng(hashString(ipa))
  const unit = layoutSyllable([consonant], schwa, 0, 0, rng)
  const svg = sceneToSvg(unit.scene, { idPrefix: `c-${ipa}` })
  return (
    <figure style={{ margin: 0, textAlign: 'center' }}>
      <div
        style={{ width: 110, height: 110 }}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <figcaption style={{ fontSize: 18 }}>{ipa}ə</figcaption>
    </figure>
  )
}

export function GalleryPage() {
  const vowels = [...VOWELS.keys()]
  const consonants = [...CONSONANTS.keys()].filter((k) => k !== 'g')
  return (
    <div style={{ padding: 24, fontFamily: 'sans-serif', overflow: 'auto', height: '100%' }}>
      <h1>Gallifreyan render gallery</h1>

      <h2>Vowels (height × backness × rounding)</h2>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(6, 120px)',
          gap: 12,
        }}
      >
        {vowels.map((ipa) => (
          <VowelCell key={ipa} ipa={ipa} />
        ))}
      </div>

      <h2>Consonants (as Cə syllables)</h2>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 120px)',
          gap: 12,
        }}
      >
        {consonants.map((ipa) => (
          <ConsonantCell key={ipa} ipa={ipa} />
        ))}
      </div>

      <h2>Reference chart</h2>
      <img src="/reference/Galifreyan.png" style={{ maxWidth: 900 }} />
    </div>
  )
}
