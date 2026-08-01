import type { Rng } from '../gallifreyan/layout/rng'
import type { Backness, Consonant, Height, Manner, Place } from '../gallifreyan/types'
import { soundLabel } from './english'
import { consonantPool, vowelPool } from './inventory'
import {
  BACKNESS_CUE,
  BACKNESS_PLAIN,
  HEIGHT_CUE,
  HEIGHT_PLAIN,
  MANNER_CUE,
  MANNER_PLAIN,
  PLACE_PLAIN,
  VOICING_PLAIN,
} from './labels'
import type { Accent, ChoiceItem, Inventory } from './lessonTypes'

export function pick<T>(rng: Rng, xs: readonly T[]): T {
  return xs[Math.floor(rng() * xs.length)]!
}

export function shuffle<T>(rng: Rng, xs: readonly T[]): T[] {
  const out = [...xs]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/** Up to `n` distinct members of `xs`, none of them in `exclude`. */
export function sampleDistinct<T>(rng: Rng, xs: readonly T[], n: number, exclude: T[] = []): T[] {
  return shuffle(
    rng,
    xs.filter((x) => !exclude.includes(x)),
  ).slice(0, n)
}

/**
 * Every quiz glyph is redrawn from a fresh seed rather than the canonical
 * layout, so the learner has to read the topology instead of recognising a
 * picture they have already seen. Non-zero: seed 0 means "canonical".
 */
export function quizSeed(rng: Rng): number {
  return 1 + Math.floor(rng() * 1_000_000)
}

interface ChoiceSpec {
  prompt: string
  ipa: string
  correct: string
  distractors: string[]
  accent?: Accent
  seed?: number
  explain?: string
}

export function buildChoice(rng: Rng, spec: ChoiceSpec): ChoiceItem {
  const options = shuffle(rng, [spec.correct, ...spec.distractors])
  return {
    prompt: spec.prompt,
    ipa: spec.ipa,
    accent: spec.accent,
    seed: spec.seed,
    options,
    answer: options.indexOf(spec.correct),
    explain: spec.explain,
  }
}

/** Consonants need a carrier vowel to render at all; schwa is the plainest. */
export const CARRIER = 'ə'

/** Sentence-case, so a `soundLabel` can open an explanation. */
function cap(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// --- Vowel quizzes -------------------------------------------------------

/**
 * "Which vowel sound is this?" — options are English anchors ("ee as in see"),
 * never bare IPA. The symbol is only shown afterwards, in the explanation.
 */
export function identifyVowel(rng: Rng, inv: Inventory, accent?: Accent): ChoiceItem {
  const pool = vowelPool(inv)
  const target = pick(rng, pool)
  const others = sampleDistinct(
    rng,
    pool.map((v) => v.ipa),
    3,
    [target.ipa],
  )
  return buildChoice(rng, {
    prompt: 'Which vowel sound is this?',
    ipa: target.ipa,
    correct: soundLabel(target.ipa),
    distractors: others.map((ipa) => soundLabel(ipa)),
    accent,
    seed: quizSeed(rng),
    explain: `${cap(soundLabel(target.ipa))}: ${HEIGHT_CUE[target.height]}, and ${
      BACKNESS_CUE[target.backness]
    }. /${target.ipa}/`,
  })
}

export function vowelBackness(rng: Rng, inv: Inventory, accent?: Accent): ChoiceItem {
  const pool = vowelPool(inv)
  const target = pick(rng, pool)
  const values: Backness[] = ['front', 'central', 'back']
  return buildChoice(rng, {
    prompt: 'Where in the mouth is this vowel made?',
    ipa: target.ipa,
    correct: BACKNESS_PLAIN[target.backness],
    distractors: values.filter((b) => b !== target.backness).map((b) => BACKNESS_PLAIN[b]),
    accent,
    seed: quizSeed(rng),
    explain: `${cap(soundLabel(target.ipa))}: ${BACKNESS_PLAIN[
      target.backness
    ].toLowerCase()} — ${BACKNESS_CUE[target.backness]}. /${target.ipa}/`,
  })
}

export function vowelHeight(rng: Rng, inv: Inventory, accent?: Accent): ChoiceItem {
  const pool = vowelPool(inv)
  const target = pick(rng, pool)
  const heights = [...new Set(pool.map((v) => v.height))]
  return buildChoice(rng, {
    prompt: 'How open is your mouth for this vowel?',
    ipa: target.ipa,
    correct: HEIGHT_PLAIN[target.height],
    distractors: sampleDistinct(rng, heights, 3, [target.height]).map(
      (h: Height) => HEIGHT_PLAIN[h],
    ),
    accent,
    seed: quizSeed(rng),
    explain: `${cap(soundLabel(target.ipa))}: ${HEIGHT_PLAIN[target.height].toLowerCase()} — ${
      HEIGHT_CUE[target.height]
    }. /${target.ipa}/`,
  })
}

// --- Consonant quizzes ---------------------------------------------------

function carried(c: Consonant): string {
  return `${c.ipa}${CARRIER}`
}

/** "Which sound is this?" — shown on a plain *uh* carrier, as /Cə/. */
export function identifyConsonant(rng: Rng, inv: Inventory, accent?: Accent): ChoiceItem {
  const pool = consonantPool(inv)
  const target = pick(rng, pool)
  const others = sampleDistinct(
    rng,
    pool.map((c) => c.ipa),
    3,
    [target.ipa],
  )
  return buildChoice(rng, {
    prompt: 'Which sound is on this circle?',
    ipa: carried(target),
    correct: soundLabel(target.ipa),
    distractors: others.map((ipa) => soundLabel(ipa)),
    accent,
    seed: quizSeed(rng),
    explain: `${cap(soundLabel(target.ipa))}: ${PLACE_PLAIN[target.place].toLowerCase()}, ${MANNER_PLAIN[
      target.manner
    ].toLowerCase()}, ${VOICING_PLAIN[target.voiced ? 'voiced' : 'voiceless'].toLowerCase()}. /${
      target.ipa
    }/`,
  })
}

export function consonantPlace(rng: Rng, inv: Inventory, accent?: Accent): ChoiceItem {
  const pool = consonantPool(inv)
  const target = pick(rng, pool)
  const places = [...new Set(pool.map((c) => c.place))]
  return buildChoice(rng, {
    prompt: 'Where in the mouth is this sound made?',
    ipa: carried(target),
    correct: PLACE_PLAIN[target.place],
    distractors: sampleDistinct(rng, places, 3, [target.place]).map((p: Place) => PLACE_PLAIN[p]),
    accent,
    seed: quizSeed(rng),
    explain: `${cap(soundLabel(target.ipa))}: ${PLACE_PLAIN[
      target.place
    ].toLowerCase()}. Where in the mouth is written by how the two lines connect and where they cross. /${target.ipa}/`,
  })
}

export function consonantManner(rng: Rng, inv: Inventory, accent?: Accent): ChoiceItem {
  const pool = consonantPool(inv)
  const target = pick(rng, pool)
  const manners = [...new Set(pool.map((c) => c.manner))]
  return buildChoice(rng, {
    prompt: 'How is this sound made?',
    ipa: carried(target),
    correct: MANNER_PLAIN[target.manner],
    distractors: sampleDistinct(rng, manners, 3, [target.manner]).map(
      (m: Manner) => MANNER_PLAIN[m],
    ),
    accent,
    seed: quizSeed(rng),
    explain: `${cap(soundLabel(target.ipa))}: ${MANNER_PLAIN[target.manner].toLowerCase()} — ${
      MANNER_CUE[target.manner]
    }. /${target.ipa}/`,
  })
}

export function consonantVoicing(rng: Rng, inv: Inventory, accent?: Accent): ChoiceItem {
  const pool = consonantPool(inv)
  const target = pick(rng, pool)
  return buildChoice(rng, {
    // Put a finger on your throat and the answer is physical, not theoretical.
    prompt: 'Does your throat buzz on this sound?',
    ipa: carried(target),
    correct: VOICING_PLAIN[target.voiced ? 'voiced' : 'voiceless'],
    distractors: [VOICING_PLAIN[target.voiced ? 'voiceless' : 'voiced']],
    accent,
    seed: quizSeed(rng),
    explain: target.voiced
      ? `${cap(soundLabel(target.ipa))} buzzes — no dot triplet on any line. Buzzing is the default. /${target.ipa}/`
      : `${cap(soundLabel(target.ipa))} does not buzz — three dots run along one of its lines. /${target.ipa}/`,
  })
}

/** "How many consonants?" — one intersection per consonant (SPEC §4.1). */
export function countConsonants(rng: Rng, inv: Inventory, accent?: Accent): ChoiceItem {
  const pool = consonantPool(inv).map((c) => c.ipa)
  // Distinct, and all in the onset: repeating a consonant would give an
  // unpronounceable cluster the layout has no reason to handle well.
  const n = Math.min(1 + Math.floor(rng() * 3), pool.length)
  const chosen = sampleDistinct(rng, pool, n)
  const ipa = `${chosen.join('')}${CARRIER}`
  return buildChoice(rng, {
    prompt: 'How many consonants are on this circle?',
    ipa,
    correct: String(n),
    distractors: [1, 2, 3, 4]
      .filter((k) => k !== n)
      .slice(0, 3)
      .map(String),
    accent,
    seed: quizSeed(rng),
    explain: `Count the crossings — every intersection of two lines is exactly one consonant. This is /${ipa}/.`,
  })
}
