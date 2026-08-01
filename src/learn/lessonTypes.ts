import type { Backness, Height, Manner, Place } from '../gallifreyan/types'
import type { NodeTag } from '../gallifreyan/layout/sceneTypes'
import type { Rng } from '../gallifreyan/layout/rng'

/**
 * Which features a lesson highlights. `dim` greys everything else so the
 * accented feature reads as the subject rather than as decoration.
 */
export interface Accent {
  tags: NodeTag[]
  dim?: boolean
}

export type Block =
  /** one or two sentences — the lessons lead with glyphs, not prose */
  | { kind: 'note'; text: string }
  | {
      kind: 'glyph'
      ipa: string
      caption?: string
      accent?: Accent
      startIndicator?: boolean
      seed?: number
    }
  /** the workhorse: glyphs side by side differing in exactly one feature */
  | {
      kind: 'compare'
      caption?: string
      items: Array<{
        ipa: string
        label: string
        accent?: Accent
        seed?: number
        startIndicator?: boolean
      }>
    }
  | { kind: 'table'; head: string[]; rows: string[][] }

/**
 * What a learner has met by the end of a lesson. Everything a lesson shows —
 * its own glyphs and its quiz draws — must fall inside this, and the
 * inventories widen monotonically down the sequence, which is what guarantees
 * a lesson never leans on a concept it has not introduced.
 *
 * An omitted feature list means "all values allowed".
 */
export interface Inventory {
  places?: Place[]
  manners?: Manner[]
  heights?: Height[]
  backnesses?: Backness[]
  /**
   * When set, only these IPA symbols are in play. The feature lists cannot
   * express the English subset on their own — 'bilabial' admits /β/ alongside
   * /p b m/, 'close back' admits /ɯ/ alongside /u/ — so the lessons pin the
   * inventory to ENGLISH_PHONEMES (src/learn/english.ts) with this.
   */
  phonemes?: string[]
  /** rounded vowels (the inner-boundary dot triplet, SPEC §5.4) introduced */
  rounding: boolean
  /** voiceless consonants (the on-line dot triplet, SPEC §4.4) introduced */
  voicing: boolean
  maxSyllables: number
  diphthongs: boolean
}

export interface ChoiceItem {
  prompt: string
  /** the glyph the learner is looking at */
  ipa: string
  accent?: Accent
  seed?: number
  options: string[]
  /** index into `options` */
  answer: number
  /** shown after answering, e.g. "/u/ is back — the inner circle pokes out." */
  explain?: string
}

export type Quiz =
  /** multiple choice over a single glyph, redrawn from the rng each round */
  | { kind: 'choice'; make: (rng: Rng) => ChoiceItem }
  /** type the English word, drawn from the lesson's constrained pool */
  | { kind: 'word' }
  | { kind: 'none' }

export interface Lesson {
  /** URL slug: ?learn=<id> */
  id: string
  title: string
  /** SPEC section(s) this lesson covers, e.g. '§5.2' */
  spec: string
  /** one line under the title */
  lede: string
  blocks: Block[]
  inventory: Inventory
  quiz: Quiz
  /** choice quizzes only; default 4 */
  quizCount?: number
  /**
   * This lesson deliberately shows glyphs the learner cannot decode yet — the
   * opening lesson's motivating examples. It is skipped when the monotonic
   * inventory chain is checked, so it cannot force every later lesson wide.
   */
  preview?: boolean
}
