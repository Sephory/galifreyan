import { describe, expect, it } from 'vitest'
import { isWordSvgError, renderWordSvg } from '../src/gallifreyan/render/wordSvg'
import { tokenizeIpa } from '../src/gallifreyan/ipa/tokenize'
import { layoutWord } from '../src/gallifreyan/layout/layoutWord'
import { hashString, makeRng } from '../src/gallifreyan/layout/rng'
import type { NodeTag, Scene } from '../src/gallifreyan/layout/sceneTypes'
import { ENGLISH_PHONEMES, soundLabel } from '../src/learn/english'
import { allowsIpa, consonantPool, isSubsetOf, vowelPool } from '../src/learn/inventory'
import { LESSONS } from '../src/learn/lessons'
import type { Accent, Block, Lesson } from '../src/learn/lessonTypes'
import { filterPool, loadWordPool } from '../src/learn/wordPool'

interface RenderedGlyph {
  ipa: string
  accent?: Accent
  startIndicator?: boolean
  seed?: number
}

/** Every IPA string a lesson renders, exactly as the page will render it. */
function glyphsOf(lesson: Lesson): RenderedGlyph[] {
  const out: RenderedGlyph[] = []
  for (const block of lesson.blocks as Block[]) {
    if (block.kind === 'glyph') {
      out.push({
        ipa: block.ipa,
        accent: block.accent,
        startIndicator: block.startIndicator,
        seed: block.seed,
      })
    } else if (block.kind === 'compare') {
      out.push(...block.items)
    }
  }
  return out
}

/** Tags actually present in a laid-out scene, including hole and clip rims. */
function tagsInScene(layers: Scene[]): Set<NodeTag> {
  const tags = new Set<NodeTag>()
  for (const layer of layers) {
    for (const f of layer.fills) {
      if (f.tag) tags.add(f.tag)
      for (const h of f.holes ?? []) if (h.tag) tags.add(h.tag)
      if (f.clipTo?.tag) tags.add(f.clipTo.tag)
    }
    for (const s of layer.strokes) if (s.tag) tags.add(s.tag)
    for (const m of layer.marks) if (m.tag) tags.add(m.tag)
  }
  return tags
}

describe('lesson sequence', () => {
  it('has unique, URL-safe ids and a spec citation each', () => {
    const seen = new Set<string>()
    for (const lesson of LESSONS) {
      expect(lesson.id, `${lesson.id}: not URL-safe`).toMatch(/^[a-z0-9-]+$/)
      expect(seen.has(lesson.id), `${lesson.id}: duplicate id`).toBe(false)
      seen.add(lesson.id)
      expect(lesson.spec, `${lesson.id}: missing spec citation`).toMatch(/§/)
      expect(lesson.title.length, `${lesson.id}: missing title`).toBeGreaterThan(0)
      expect(lesson.lede.length, `${lesson.id}: missing lede`).toBeGreaterThan(0)
      expect(lesson.blocks.length, `${lesson.id}: no blocks`).toBeGreaterThan(0)
    }
  })

  // The core guarantee: a lesson can never lean on a concept introduced later.
  // `preview` lessons show glyphs the learner cannot decode yet on purpose, so
  // they sit outside the chain rather than forcing every later lesson wide.
  it('widens its inventory monotonically', () => {
    const chained = LESSONS.filter((l) => !l.preview)
    for (let i = 1; i < chained.length; i++) {
      const prev = chained[i - 1]!
      const next = chained[i]!
      expect(
        isSubsetOf(prev.inventory, next.inventory),
        `${prev.id} → ${next.id}: inventory narrows`,
      ).toBe(true)
    }
  })

  // The course teaches English, not the full IPA chart (SPEC §8). Without this
  // an edit could quietly readmit /ʁ/ by widening a place list.
  it('never leaves the English phoneme inventory', () => {
    for (const lesson of LESSONS) {
      const { phonemes } = lesson.inventory
      expect(phonemes, `${lesson.id}: inventory is not pinned to English`).toBeDefined()
      for (const ipa of phonemes ?? []) {
        expect(
          ENGLISH_PHONEMES.includes(ipa),
          `${lesson.id}: /${ipa}/ is not an English sound`,
        ).toBe(true)
      }
    }
  })
})

// Quiz options are these strings, so a missing or colliding label would show
// the learner raw IPA or two indistinguishable answers.
describe('English sound labels', () => {
  const finalInventory = LESSONS[LESSONS.length - 1]!.inventory
  const everySound = [
    ...consonantPool(finalInventory).map((c) => c.ipa),
    ...vowelPool(finalInventory).map((v) => v.ipa),
  ]

  it('covers every sound the lessons can draw', () => {
    for (const ipa of everySound) {
      expect(soundLabel(ipa), `/${ipa}/ has no English anchor`).not.toBe(`/${ipa}/`)
    }
  })

  it('gives each sound a distinct label', () => {
    const labels = everySound.map((ipa) => soundLabel(ipa))
    expect(new Set(labels).size, `collision among: ${labels.join(', ')}`).toBe(labels.length)
  })
})

describe('lesson content', () => {
  for (const lesson of LESSONS) {
    it(`${lesson.id}: every glyph renders`, () => {
      for (const { ipa, startIndicator, seed } of glyphsOf(lesson)) {
        const result = renderWordSvg(ipa, seed ?? 0, startIndicator ?? false, `t-${lesson.id}`)
        expect(isWordSvgError(result), `${lesson.id}: /${ipa}/ failed to render`).toBe(false)
      }
    })

    // Layout is synchronous and a pathological cluster can take tens of
    // seconds (see /wɔlts/), which would freeze the lesson page outright.
    // Authored glyphs are ours to choose, so hold them to a budget.
    it(`${lesson.id}: every glyph lays out quickly`, () => {
      for (const { ipa, startIndicator } of glyphsOf(lesson)) {
        const started = Date.now()
        layoutWord(tokenizeIpa(ipa), { startIndicator })
        const elapsed = Date.now() - started
        expect(elapsed, `${lesson.id}: /${ipa}/ took ${elapsed}ms to lay out`).toBeLessThan(2000)
      }
    }, 60000)

    it(`${lesson.id}: every glyph stays inside the lesson's inventory`, () => {
      for (const { ipa } of glyphsOf(lesson)) {
        expect(
          allowsIpa(lesson.inventory, ipa),
          `${lesson.id}: /${ipa}/ uses a concept the lesson has not introduced`,
        ).toBe(true)
      }
    })

    it(`${lesson.id}: every accented tag exists in the glyph it accents`, () => {
      for (const { ipa, accent, startIndicator } of glyphsOf(lesson)) {
        if (!accent) continue
        const layout = layoutWord(tokenizeIpa(ipa), { startIndicator })
        const present = tagsInScene(layout.layers)
        for (const tag of accent.tags) {
          expect(present.has(tag), `${lesson.id}: /${ipa}/ has no '${tag}' to accent`).toBe(true)
        }
      }
    })
  }
})

describe('quizzes', () => {
  const SEEDS = 40

  for (const lesson of LESSONS) {
    if (lesson.quiz.kind !== 'choice') continue
    const { make } = lesson.quiz
    it(`${lesson.id}: generates well-formed choice items`, () => {
      for (let s = 0; s < SEEDS; s++) {
        const item = make(makeRng(hashString(`${lesson.id}:${s}`)))
        const where = `${lesson.id} seed ${s}`
        expect(item.options.length, `${where}: too few options`).toBeGreaterThanOrEqual(2)
        expect(new Set(item.options).size, `${where}: duplicate options`).toBe(item.options.length)
        expect(item.answer, `${where}: answer out of range`).toBeGreaterThanOrEqual(0)
        expect(item.answer, `${where}: answer out of range`).toBeLessThan(item.options.length)
        expect(item.prompt.length, `${where}: empty prompt`).toBeGreaterThan(0)
        expect(
          allowsIpa(lesson.inventory, item.ipa),
          `${where}: /${item.ipa}/ is outside the lesson's inventory`,
        ).toBe(true)
        const rendered = renderWordSvg(item.ipa, item.seed ?? 0, false, `q-${lesson.id}`)
        expect(isWordSvgError(rendered), `${where}: /${item.ipa}/ failed to render`).toBe(false)
      }
    }, 30000)
  }
})

describe('word quizzes', () => {
  it('every word lesson has a usable pool', async () => {
    const pool = await loadWordPool()
    expect(pool.length, 'the transcribed word pool is empty').toBeGreaterThan(1000)
    for (const lesson of LESSONS) {
      if (lesson.quiz.kind !== 'word') continue
      const usable = filterPool(pool, lesson.inventory)
      expect(usable.length, `${lesson.id}: only ${usable.length} words in scope`).toBeGreaterThan(20)
    }
  }, 60000)

  it('drawn words never exceed their lesson inventory', async () => {
    const pool = await loadWordPool()
    for (const lesson of LESSONS) {
      if (lesson.quiz.kind !== 'word') continue
      for (const entry of filterPool(pool, lesson.inventory).slice(0, 50)) {
        expect(
          allowsIpa(lesson.inventory, entry.ipa),
          `${lesson.id}: "${entry.word}" (/${entry.ipa}/) is out of scope`,
        ).toBe(true)
      }
    }
  }, 60000)
})

describe('accent rendering', () => {
  it('leaves default output untouched', () => {
    const plain = renderWordSvg('kəm.pæn.jən', 0, false, 'a')
    const alsoPlain = renderWordSvg('kəm.pæn.jən', 0, false, 'a', {})
    if (isWordSvgError(plain) || isWordSvgError(alsoPlain)) throw new Error('render failed')
    expect(alsoPlain.svg).toBe(plain.svg)
    expect(plain.svg).toContain('black')
  })

  it('paints accented nodes and dims the rest', () => {
    const accented = renderWordSvg('kəm.pæn.jən', 0, false, 'b', {
      accent: '#c58a2e',
      accentTags: ['line'],
      dim: '#cdcabd',
    })
    if (isWordSvgError(accented)) throw new Error('render failed')
    expect(accented.svg).toContain('#c58a2e')
    expect(accented.svg).toContain('#cdcabd')
    // Mask internals must stay literal black/white; nothing visible stays black.
    const visible = accented.svg.replace(/<mask[\s\S]*?<\/mask>/g, '')
    expect(visible).not.toMatch(/(fill|stroke)="black"/)
  })

  it('accents an inner circle that is only a hole in a filled disc', () => {
    // A close vowel has no inner stroke node — its inner boundary is the hole
    // in the outer fill, and it is masked away over the fill. Both paths have
    // to end up brass, or the height lessons show nothing.
    const svg = renderWordSvg('i', 0, false, 'c', {
      accent: '#c58a2e',
      accentTags: ['inner'],
      dim: '#cdcabd',
    })
    if (isWordSvgError(svg)) throw new Error('render failed')
    expect(svg.svg).toContain('#c58a2e')
  })
})
