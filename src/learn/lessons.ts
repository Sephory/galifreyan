import type { Backness, Height, Manner, Place } from '../gallifreyan/types'
import { ENGLISH_PHONEMES, shortLabel } from './english'
import type { Inventory, Lesson } from './lessonTypes'
import {
  buildChoice,
  consonantManner,
  consonantPlace,
  consonantVoicing,
  countConsonants,
  identifyConsonant,
  identifyVowel,
  pick,
  vowelBackness,
  vowelHeight,
} from './quizHelpers'

/*
 * The lesson sequence.
 *
 * Two reorderings against SPEC.md, both forced by what a learner can actually
 * hold onto:
 *
 * 1. Vowels before consonants. The vowel *is* the frame consonants are drawn
 *    onto, so it has to come first.
 * 2. Manner before place. English has no bilabial fricative, so the place
 *    lessons cannot be taught fricative-only — but manner and voicing can be
 *    taught entirely on alveolar sounds (/z ɹ l d n t s/), where the lines stay
 *    put and only the mark changes. That is a better contrast anyway.
 *
 * The course teaches the English sound system, not the full IPA: every
 * inventory is pinned to ENGLISH_PHONEMES, and every sound is introduced by the
 * letters that spell it. See src/learn/english.ts.
 *
 * Each lesson carries the inventory a learner has met by the end of it, and the
 * inventories only ever widen (asserted in test/learn.test.ts). Nothing a
 * lesson shows, and nothing its quiz can draw, falls outside that inventory.
 */

const FRONT_PLACES: Place[] = ['bilabial', 'labiodental', 'dental']
const BACK_PLACES: Place[] = ['palatal', 'velar', 'glottal']
/**
 * The four places with a voiced English fricative. This is everything the
 * crossing, manner and voicing lessons need — they show these lines long before
 * the place lessons say what the differences mean, exactly as the height lesson
 * shows a third circle before naming it.
 */
const FRICATIVE_PLACES: Place[] = ['labiodental', 'dental', 'alveolar', 'postalveolar']
const ENGLISH_PLACES: Place[] = [...FRONT_PLACES, 'alveolar', 'postalveolar', ...BACK_PLACES]

const ALL_HEIGHTS: Height[] = [
  'close',
  'nearClose',
  'closeMid',
  'mid',
  'openMid',
  'nearOpen',
  'open',
]
const ALL_BACKNESSES: Backness[] = ['front', 'central', 'back']
const AT_CROSSING_MANNERS: Manner[] = ['fricative', 'approximant', 'lateral']
const ENGLISH_MANNERS: Manner[] = [...AT_CROSSING_MANNERS, 'plosive', 'nasal']

// Each inventory extends the one above it, so the sequence is monotonic by
// construction rather than by careful bookkeeping. `phonemes` is inherited by
// spread from the first, which is what keeps the whole course English.
const INV_FRAME: Inventory = {
  phonemes: ENGLISH_PHONEMES,
  places: [],
  manners: [],
  heights: ['mid'],
  backnesses: ['central'],
  rounding: false,
  voicing: false,
  maxSyllables: 1,
  diphthongs: false,
}
// Three heights that are all *unfilled*, so a backness comparison varies only
// the inner circle's position: /e/ front, /ə/ central, /ʌ/ back.
const INV_BACKNESS: Inventory = {
  ...INV_FRAME,
  heights: ['mid', 'closeMid', 'openMid'],
  backnesses: ALL_BACKNESSES,
}
const INV_HEIGHT: Inventory = { ...INV_BACKNESS, heights: ALL_HEIGHTS }
const INV_CROSSING: Inventory = { ...INV_HEIGHT, places: FRICATIVE_PLACES, manners: ['fricative'] }
const INV_MANNER_AT: Inventory = { ...INV_CROSSING, manners: AT_CROSSING_MANNERS }
const INV_MANNER_AWAY: Inventory = { ...INV_MANNER_AT, manners: ENGLISH_MANNERS }
const INV_VOICING: Inventory = { ...INV_MANNER_AWAY, voicing: true }
const INV_PLACE_FRONT: Inventory = {
  ...INV_VOICING,
  places: [...FRICATIVE_PLACES, ...FRONT_PLACES],
}
const INV_PLACE_INNER: Inventory = { ...INV_PLACE_FRONT, places: ENGLISH_PLACES }
const INV_ROUNDING: Inventory = { ...INV_PLACE_INNER, rounding: true }
const INV_WORDS: Inventory = { ...INV_ROUNDING, maxSyllables: 5 }
const INV_DIPHTHONGS: Inventory = { ...INV_WORDS, diphthongs: true }

// The place lessons all sit on the same wide inventory, so their quizzes get an
// explicitly narrowed one — a learner is only asked about places already named.
const QUIZ_PLACE_FRONT: Inventory = { ...INV_PLACE_FRONT, places: FRONT_PLACES }
const QUIZ_PLACE_TRAVERSE: Inventory = {
  ...INV_PLACE_FRONT,
  places: [...FRONT_PLACES, 'alveolar', 'postalveolar'],
}

/** Accent presets — brass on the feature under discussion, everything else greyed. */
const ONLY = (...tags: Array<'outer' | 'inner' | 'third' | 'rounding' | 'line' | 'manner' | 'voicing' | 'tick'>) =>
  ({ tags, dim: true }) as const

export const LESSONS: Lesson[] = [
  {
    id: 'premise',
    title: 'Sound, not spelling',
    spec: '§1',
    lede: 'The glyphs follow your mouth, not the page.',
    // Whole words the learner cannot possibly decode yet — that is the point,
    // and it is why this lesson sits outside the monotonic inventory chain.
    preview: true,
    blocks: [
      {
        kind: 'note',
        text: 'English spelling and English sound came apart centuries ago. This script sides with the sound, which turns out to make it easier, not harder — but it does mean the letters you know are a starting point rather than the answer.',
      },
      {
        kind: 'compare',
        // Both single-circle words: a diphthong here would show two circles and
        // contradict the "one circle per syllable" note further down the page.
        caption: 'Different letters, same sound — so the same mark turns up in both.',
        items: [
          { ipa: 'fɪʃ', label: 'fish — spelled f' },
          { ipa: 'læf', label: 'laugh — spelled gh' },
        ],
      },
      {
        kind: 'compare',
        caption: 'And the reverse: one letter, two different sounds, two different glyphs.',
        items: [
          { ipa: 'kæt', label: 'cat — c is a k sound' },
          { ipa: 'ˈsɪ.ti', label: 'city — c is an s sound' },
        ],
      },
      {
        kind: 'glyph',
        ipa: 'tu',
        caption: 'to, too and two are one identical drawing. Homophones are spelled the same here.',
      },
      {
        kind: 'note',
        text: 'So the deal is: about forty sounds instead of twenty-six letters, and no silent ones. The rest of the course shows which letters make which — starting with the circle everything is drawn on.',
      },
      {
        kind: 'glyph',
        ipa: 'ə',
        caption:
          'The smallest word there is — the a of "a dog". One syllable, the plain uh vowel, no consonants at all.',
      },
      {
        kind: 'note',
        text: 'Every syllable is one circle with a second circle inside it. The band between them is the ring. Everything else in the script is drawn onto this frame.',
      },
      {
        kind: 'compare',
        caption: 'The whole script lives on these two circles.',
        items: [
          { ipa: 'ə', label: 'Outer circle', accent: ONLY('outer') },
          { ipa: 'ə', label: 'Inner circle', accent: ONLY('inner') },
        ],
      },
    ],
    inventory: INV_DIPHTHONGS,
    quiz: { kind: 'none' },
  },

  {
    id: 'vowel-frame',
    title: 'The circle is the vowel',
    spec: '§1, §5.1',
    lede: 'Not a glyph inside the circle — the circle itself.',
    blocks: [
      {
        kind: 'note',
        text: 'The vowel is not written inside the frame. The frame *is* the vowel. Change the vowel and the circles themselves change.',
      },
      {
        kind: 'compare',
        caption: 'Three different vowels. Nothing is written inside them.',
        items: [
          { ipa: 'ə', label: 'the a in about' },
          { ipa: 'e', label: 'the start of the a in cake' },
          { ipa: 'ʌ', label: 'the u in cup' },
        ],
      },
      {
        kind: 'note',
        text: 'Three things vary: where the inner circle sits, what is filled in, and whether a small third circle rides the inner boundary — you can see one on cake and cup above, and none on about. The next lesson takes the first on its own; the one after that takes the other two together, since they work as a pair.',
      },
    ],
    inventory: INV_BACKNESS,
    quiz: {
      kind: 'choice',
      make: (rng) =>
        pick(rng, [
          buildChoice(rng, {
            prompt: 'Where is the vowel written in this syllable?',
            ipa: 'e',
            correct: 'It is the circles themselves',
            distractors: [
              'Inside the inner circle',
              'In the ring, between the circles',
              'It is not written at all',
            ],
            explain: 'A syllable circle *is* its vowel — there is no separate vowel glyph.',
          }),
          buildChoice(rng, {
            prompt: 'How many syllables does one circle represent?',
            ipa: 'ʌ',
            correct: 'Exactly one',
            distractors: ['One per consonant', 'One per word', 'As many as fit'],
            explain: 'One circle, one syllable. Longer words chain several circles together.',
          }),
        ]),
    },
    quizCount: 2,
  },

  {
    id: 'backness',
    title: 'Where in the mouth',
    spec: '§5.2',
    lede: 'Where the inner circle sits says how far back your tongue is.',
    blocks: [
      {
        kind: 'note',
        text: 'Say the ee in see, then the oo in food. Your tongue slides from the front of your mouth to the back. The script writes that with the inner circle: touching the outer one, floating free inside it, or pushing through it.',
      },
      {
        kind: 'compare',
        caption:
          'Nothing is filled in any of these. Ignore the small third circle too — watch only where the inner circle sits.',
        items: [
          { ipa: 'e', label: 'Front — touching · the start of the a in cake', accent: ONLY('inner') },
          { ipa: 'ə', label: 'Middle — floating free · the a in about', accent: ONLY('inner') },
          { ipa: 'ʌ', label: 'Back — crossing · the u in cup', accent: ONLY('inner') },
        ],
      },
      {
        kind: 'note',
        text: 'Which direction the inner circle sits in carries no meaning — only whether it touches, floats, or crosses. A back vowel is the easiest to spot: its inner circle is cut off by the outer boundary, because it is never drawn outside it.',
      },
    ],
    inventory: INV_BACKNESS,
    quiz: { kind: 'choice', make: (rng) => vowelBackness(rng, INV_BACKNESS, ONLY('inner')) },
  },

  {
    id: 'height',
    title: 'How open your mouth is',
    spec: '§5.3',
    lede: 'What is filled, plus a third circle, says how far your jaw drops.',
    blocks: [
      {
        kind: 'note',
        text: 'Say see, sit, bed, cat in order and your jaw drops a step each time. There are seven steps, and as the vowel opens the fill migrates inward: the outer circle is filled at the top, nothing is filled in the middle, the inner circle is filled at the bottom. Only one circle is ever filled.',
      },
      {
        kind: 'compare',
        caption: 'Front of the mouth throughout, opening step by step.',
        items: [
          { ipa: 'i', label: 'the ee in see' },
          { ipa: 'ɪ', label: 'the i in sit' },
          { ipa: 'e', label: 'the start of the a in cake' },
          { ipa: 'ə', label: 'the a in about' },
          { ipa: 'ɛ', label: 'the e in bed' },
          { ipa: 'æ', label: 'the a in cat' },
          { ipa: 'a', label: 'the start of the i in bike' },
        ],
      },
      {
        kind: 'note',
        text: 'A small third circle on the inner boundary splits each step in two, depending on whether it is absent, unfilled, or filled.',
      },
      {
        kind: 'compare',
        caption: 'The third circle, highlighted.',
        items: [
          { ipa: 'ɪ', label: 'Unfilled · the i in sit', accent: ONLY('third') },
          { ipa: 'ɛ', label: 'Filled · the e in bed', accent: ONLY('third') },
        ],
      },
      {
        kind: 'table',
        head: ['Sound', 'How open', 'Filled', 'Third circle'],
        rows: [
          ['the ee in see', 'Nearly shut (close)', 'outer', '—'],
          ['the i in sit', 'Almost shut (near-close)', 'outer', 'unfilled'],
          ['the start of the a in cake', 'A little open (close-mid)', '—', 'unfilled'],
          ['the a in about', 'Half open (mid)', '—', '—'],
          ['the e in bed', 'More than half (open-mid)', '—', 'filled'],
          ['the a in cat', 'Almost wide (near-open)', 'inner', 'unfilled'],
          ['the start of the i in bike', 'Wide open (open)', 'inner', '—'],
        ],
      },
    ],
    inventory: INV_HEIGHT,
    quiz: { kind: 'choice', make: (rng) => vowelHeight(rng, INV_HEIGHT) },
  },

  {
    id: 'vowel-review',
    title: 'Reading a vowel',
    spec: '§3, §5',
    lede: 'The two together name the sound.',
    blocks: [
      {
        kind: 'note',
        text: 'A syllable can be a vowel on its own. Read the inner circle first for where in the mouth, then the fill and the third circle for how open.',
      },
      {
        kind: 'compare',
        items: [
          { ipa: 'æ', label: 'Front, almost wide → the a in cat' },
          { ipa: 'ɑ', label: 'Back, wide open → the o in hot' },
          { ipa: 'ɪ', label: 'Front, almost shut → the i in sit' },
        ],
      },
      {
        kind: 'note',
        text: 'The four rounded vowels — food, book, saw, go — are held back until a later lesson, because they need one extra mark.',
      },
    ],
    inventory: INV_HEIGHT,
    quiz: { kind: 'choice', make: (rng) => identifyVowel(rng, INV_HEIGHT) },
    quizCount: 5,
  },

  {
    id: 'consonant-pair',
    title: 'Consonants are crossings',
    spec: '§4.1',
    lede: 'Two lines that cross. The crossing is the consonant.',
    blocks: [
      {
        kind: 'note',
        text: 'A consonant is a pair of straight lines drawn across the frame, and the point where they cross is the consonant itself. Lines never cross by accident.',
      },
      {
        kind: 'glyph',
        ipa: 'və',
        caption: 'One crossing — one consonant. This is a v, riding the plain uh vowel.',
        accent: ONLY('line'),
      },
      {
        kind: 'note',
        text: 'A consonant needs a circle to sit on, so from here on single sounds are shown on that plain uh vowel: what you are looking at is really the syllable *vuh*.',
      },
      {
        kind: 'note',
        text: 'Counting consonants, then, is just counting crossings. Where the lines run and what is marked on them is the next three lessons — for now, only count.',
      },
      {
        kind: 'compare',
        items: [
          { ipa: 'və', label: 'One' },
          { ipa: 'vðə', label: 'Two' },
          { ipa: 'vðzə', label: 'Three' },
        ],
      },
    ],
    inventory: INV_CROSSING,
    quiz: { kind: 'choice', make: (rng) => countConsonants(rng, INV_CROSSING) },
  },

  {
    id: 'manner-at',
    title: 'Marks at the crossing',
    spec: '§4.3',
    lede: 'A small mark on the crossing says how the sound is made.',
    blocks: [
      {
        kind: 'note',
        text: 'Every consonant so far has been hissed — a bare crossing with no mark, like s, z, f and th. Other kinds of sound add a mark right at the crossing.',
      },
      {
        kind: 'compare',
        caption: 'The same lines every time — the tongue is behind the teeth for all three. Only the mark changes.',
        items: [
          // Nothing to accent on a bare crossing, so highlight its lines instead.
          { ipa: 'zə', label: 'z — hissed, no mark', accent: ONLY('line') },
          { ipa: 'ɹə', label: 'r — glided, a circle around it', accent: ONLY('manner') },
          { ipa: 'lə', label: 'l — round the sides of the tongue, a half circle', accent: ONLY('manner') },
        ],
      },
      {
        kind: 'note',
        text: 'The mark says nothing about where in the mouth the sound is made — the lines are still doing that job, independently.',
      },
    ],
    inventory: INV_MANNER_AT,
    quiz: { kind: 'choice', make: (rng) => consonantManner(rng, INV_MANNER_AT, ONLY('manner')) },
  },

  {
    id: 'manner-away',
    title: 'Marks that sit off the crossing',
    spec: '§4.3',
    lede: 'Two more sounds reuse a familiar shape, displaced along a line.',
    blocks: [
      {
        kind: 'note',
        text: 'Stopped sounds — b, d, g, p, t, k — and nose sounds — m, n, ng — reuse shapes you have already seen, but thread them onto one of the lines instead of sitting them on the crossing. The displacement is the whole distinguishing feature.',
      },
      {
        kind: 'compare',
        caption: 'Same shape, different position — and so a different sound.',
        items: [
          { ipa: 'ɹə', label: 'r — circle *around* the crossing', accent: ONLY('manner') },
          { ipa: 'də', label: 'd — open circle *on a line*', accent: ONLY('manner') },
        ],
      },
      {
        kind: 'compare',
        caption: 'The nose sounds take a filled dot, also on a line.',
        items: [{ ipa: 'nə', label: 'n — filled dot on a line', accent: ONLY('manner') }],
      },
      {
        kind: 'note',
        text: 'A displaced mark does not move its consonant. The crossing is still what locates it, which matters once you start reading round the circle.',
      },
    ],
    inventory: INV_MANNER_AWAY,
    quiz: { kind: 'choice', make: (rng) => consonantManner(rng, INV_MANNER_AWAY, ONLY('manner')) },
    quizCount: 5,
  },

  {
    id: 'voicing',
    title: 'Buzz and no buzz',
    spec: '§4.4',
    lede: 'Three dots along a line mean the buzz is off.',
    blocks: [
      {
        kind: 'note',
        text: 'Put a finger on your throat and say zzzz, then ssss. Same tongue, same lips — the only difference is that one buzzes. English pairs up this way all over: d and t, z and s, v and f, b and p.',
      },
      {
        kind: 'note',
        text: 'Sounds buzz by default and nothing is written. A run of three small dots along one of a consonant’s lines turns the buzz off.',
      },
      {
        kind: 'compare',
        // The buzzing member has no dots by definition; its lines are
        // highlighted so the pair reads as "nothing here" vs "dots here".
        items: [
          { ipa: 'də', label: 'd — buzzes, no dots', accent: ONLY('line') },
          { ipa: 'tə', label: 't — no buzz', accent: ONLY('voicing') },
        ],
      },
      {
        kind: 'compare',
        items: [
          { ipa: 'zə', label: 'z — buzzes', accent: ONLY('line') },
          { ipa: 'sə', label: 's — no buzz', accent: ONLY('voicing') },
        ],
      },
      {
        kind: 'note',
        text: 'The dots may sit anywhere along the line. What binds them to a consonant is which line they are on.',
      },
    ],
    inventory: INV_VOICING,
    quiz: { kind: 'choice', make: (rng) => consonantVoicing(rng, INV_VOICING, ONLY('voicing')) },
  },

  {
    id: 'place-front',
    title: 'Front of the mouth',
    spec: '§4.2',
    lede: 'The outer circle is your lips, the inner circle your throat.',
    blocks: [
      {
        kind: 'note',
        text: 'Where a sound is made is written by how its two lines connect. Sounds made at the front of the mouth keep to the outer circle; as the sound moves back, the lines migrate inward.',
      },
      {
        kind: 'compare',
        caption: 'All three cross in the ring. What differs is where the lines end.',
        items: [
          { ipa: 'bə', label: 'Both lips — b, p, m · both lines outer-to-outer', accent: ONLY('line') },
          { ipa: 'və', label: 'Lip against teeth — f, v · one line reaches the inner circle', accent: ONLY('line') },
          { ipa: 'ðə', label: 'Tongue on the teeth — th · both lines reach the inner circle', accent: ONLY('line') },
        ],
      },
      {
        kind: 'note',
        text: 'Angles and lengths are free. Only the connections matter, so the same sound can be drawn a dozen ways and still read the same.',
      },
    ],
    inventory: INV_PLACE_FRONT,
    quiz: { kind: 'choice', make: (rng) => consonantPlace(rng, QUIZ_PLACE_FRONT, ONLY('line')) },
  },

  {
    id: 'place-traverse',
    title: 'Further back: lines through the middle',
    spec: '§4.2',
    lede: 'The lines start passing through the inner circle rather than stopping at it.',
    blocks: [
      {
        kind: 'note',
        text: 'Move back from the teeth to the ridge behind them and the lines begin to traverse: a line passes straight through the inner circle and out the other side. The crossing still sits in the ring.',
      },
      {
        kind: 'compare',
        items: [
          { ipa: 'də', label: 'Tongue behind the teeth — d, t, s, z, n, l, r · one line traverses', accent: ONLY('line') },
          { ipa: 'ʃə', label: 'A little further back — sh · both traverse', accent: ONLY('line') },
        ],
      },
      {
        kind: 'note',
        text: 'That first group is the busiest in English: seven of its sounds live there, told apart by their marks rather than their lines.',
      },
    ],
    inventory: INV_PLACE_FRONT,
    quiz: { kind: 'choice', make: (rng) => consonantPlace(rng, QUIZ_PLACE_TRAVERSE, ONLY('line')) },
  },

  {
    id: 'place-inner',
    title: 'Back of the mouth',
    spec: '§4.2',
    lede: 'Now the crossing itself moves inside the inner circle.',
    blocks: [
      {
        kind: 'note',
        text: 'For the last three groups the lines cross *inside* the inner circle rather than in the ring. Everything so far has crossed out in the ring, so that shift is the signal: a crossing in the middle means a sound made at the back of the mouth.',
      },
      {
        kind: 'compare',
        items: [
          { ipa: 'jə', label: 'Middle of the tongue — y', accent: ONLY('line') },
          { ipa: 'ɡə', label: 'Back of the tongue — g, k, ng, w', accent: ONLY('line') },
          { ipa: 'hə', label: 'At the vocal cords — h · both lines inner-to-inner', accent: ONLY('line') },
        ],
      },
      {
        kind: 'note',
        text: 'That is every consonant in English. You now have enough to read any single sound: the lines say where, the mark says how, the dots say whether it buzzes.',
      },
    ],
    inventory: INV_PLACE_INNER,
    // Everything is on the table now, so mix in whole-consonant questions:
    // reading where and how together is the actual skill.
    quiz: {
      kind: 'choice',
      make: (rng) =>
        rng() < 0.5
          ? consonantPlace(rng, INV_PLACE_INNER, ONLY('line'))
          : identifyConsonant(rng, INV_PLACE_INNER),
    },
    quizCount: 6,
  },

  {
    id: 'dot-locations',
    title: 'Two kinds of dot triplet',
    spec: '§4.4, §5.4',
    lede: 'Same mark, different meaning — location tells them apart.',
    blocks: [
      {
        kind: 'note',
        text: 'Four English vowels are made with rounded lips — food, book, saw, go. Rounding is written with three dots on the inner circle’s edge. The script deliberately reuses the shape it uses for the buzz: where the dots sit is what disambiguates them.',
      },
      {
        kind: 'compare',
        items: [
          { ipa: 'pə', label: 'On a line → no buzz · p', accent: ONLY('voicing') },
          { ipa: 'ɔ', label: 'On the inner circle → rounded lips · the aw in saw', accent: ONLY('rounding') },
        ],
      },
      {
        kind: 'note',
        text: 'Sometimes the dots are the only thing separating two vowels. Say cup, then saw: your tongue does not move at all, so the circles come out identical and the lips are the entire difference.',
      },
      {
        kind: 'compare',
        items: [
          { ipa: 'ʌ', label: 'Unrounded · the u in cup', accent: ONLY('inner') },
          { ipa: 'ɔ', label: 'Rounded · the aw in saw', accent: ONLY('rounding') },
        ],
      },
    ],
    inventory: INV_ROUNDING,
    quiz: {
      kind: 'choice',
      make: (rng) =>
        pick(rng, [
          buildChoice(rng, {
            prompt: 'What do these three dots mean?',
            ipa: 'pə',
            accent: ONLY('voicing'),
            correct: 'The consonant does not buzz',
            distractors: [
              'The vowel is rounded',
              'The vowel is made at the back',
              'It marks where to start reading',
            ],
            explain: 'Dots along a *line* belong to that line’s consonant, and turn the buzz off.',
          }),
          buildChoice(rng, {
            prompt: 'What do these three dots mean?',
            ipa: 'ɔ',
            accent: ONLY('rounding'),
            correct: 'The vowel is said with rounded lips',
            distractors: [
              'The consonant does not buzz',
              'The mouth is nearly shut',
              'There are three consonants',
            ],
            explain: 'Dots on the *inner circle* belong to the vowel, and mean rounded lips.',
          }),
        ]),
    },
    quizCount: 3,
  },

  {
    id: 'reading-order',
    title: 'Reading order',
    spec: '§3',
    lede: 'Start at twelve o’clock and go clockwise.',
    blocks: [
      {
        kind: 'note',
        text: 'Consonants are read clockwise from the top of the circle, ordered by where each *crossing* sits — not by where its marks ended up. A displaced circle or a run of dots can sit anywhere without changing the order.',
      },
      {
        kind: 'glyph',
        ipa: 'stɑp',
        caption: 'Three crossings, read clockwise from twelve: s, then t, then p. The word is stop.',
        accent: ONLY('line'),
      },
      {
        kind: 'note',
        text: 'From here on the quizzes use real English words. Type what you read — a homophone counts too, since the script cannot tell them apart either.',
      },
    ],
    inventory: INV_ROUNDING,
    quiz: { kind: 'word' },
  },

  {
    id: 'vowel-placement',
    title: 'Where does the vowel go?',
    spec: '§3',
    lede: 'The vowel has no slot in the clockwise sweep.',
    blocks: [
      {
        kind: 'note',
        text: 'The consonants are ordered, but the vowel’s position among them is never written. You place it yourself, by working out which arrangement is actually pronounceable.',
      },
      {
        kind: 'glyph',
        ipa: 'plæn',
        caption:
          'p, l, n in that order, around one a. The a has four places it could go — apln, paln, plan, plna — and only one of them is a thing you can say.',
      },
      {
        kind: 'note',
        text: 'In practice this is rarely ambiguous: the rules English has about which sounds can sit next to each other rule out almost every alternative.',
      },
    ],
    inventory: INV_ROUNDING,
    quiz: { kind: 'word' },
  },

  {
    id: 'start-indicator',
    title: 'The start indicator',
    spec: '§3',
    lede: 'An optional tick marking twelve o’clock.',
    blocks: [
      {
        kind: 'note',
        text: 'A short line from the outer edge toward the centre can mark the reading origin explicitly. It touches nothing else — and that isolation is exactly what tells it apart from a consonant line, which always connects to a circle or crosses another line.',
      },
      {
        kind: 'compare',
        items: [
          { ipa: 'blɛnd', label: 'Without' },
          { ipa: 'blɛnd', label: 'With the tick', startIndicator: true, accent: ONLY('tick') },
        ],
      },
      {
        kind: 'note',
        text: 'It is optional. Without it, the reader relies on the drawing’s apparent orientation.',
      },
    ],
    inventory: INV_ROUNDING,
    quiz: { kind: 'word' },
  },

  {
    id: 'word-chaining',
    title: 'Words',
    spec: '§2',
    lede: 'One circle per syllable, overlapping in order.',
    blocks: [
      {
        kind: 'note',
        text: 'A word is a chain of syllable circles. Order is written by the overlap: the first syllable is the one nothing covers, and each circle after it passes behind its predecessor.',
      },
      {
        kind: 'glyph',
        ipa: 'ˈbʌt.ən',
        caption: 'Two syllables — button. The unobstructed circle is the first.',
      },
      {
        kind: 'note',
        text: 'Because the order rides on the overlap rather than on position, a word can be laid out left to right, right to left, down a column, or curved around an arc without changing what it says.',
      },
    ],
    inventory: INV_WORDS,
    quiz: { kind: 'word' },
  },

  {
    id: 'occlusion',
    title: 'Reading through a fill',
    spec: '§6',
    lede: 'Marks over black keep a window of white around them.',
    blocks: [
      {
        kind: 'note',
        text: 'A consonant line or mark crossing a filled circle is drawn inside a cut-out window, so it stays legible against the black. Nothing is ever lost to an overlap.',
      },
      {
        kind: 'glyph',
        ipa: 'ˈnu.dəl',
        caption: 'noodle. The oo fills its circle; the consonant lines cut windows through it.',
      },
      {
        kind: 'note',
        text: 'The vowel’s own circles behave differently: over a fill they simply invert to white at exact stroke width, with no window around them. A white ring inside a black disc is an inner circle, not a consonant.',
      },
      {
        kind: 'compare',
        items: [
          { ipa: 'i', label: 'Inner circle, inverted', accent: ONLY('inner') },
          { ipa: 'ku', label: 'Consonant lines, windowed', accent: ONLY('line') },
        ],
      },
    ],
    inventory: INV_WORDS,
    quiz: { kind: 'word' },
  },

  {
    id: 'diphthongs',
    title: 'Long vowels',
    spec: '§5.5',
    lede: 'One syllable, two interlocking circles.',
    blocks: [
      {
        kind: 'note',
        text: 'Say the a in cake slowly and you will hear it move — it starts as one vowel and glides into another. English calls these long vowels; there are five of them, and the script gives each syllable two circles, one per position your mouth passes through.',
      },
      {
        kind: 'glyph',
        ipa: 'haɪ',
        caption: 'hi — one syllable, split across two circles.',
      },
      {
        kind: 'note',
        text: 'The giveaway is the border: unlike ordinary chained syllables, the second circle keeps its full outline, so the pair reads as interlocking rather than as one hiding behind the other.',
      },
      {
        kind: 'compare',
        items: [
          { ipa: 'ˈbʌt.ən', label: 'Two syllables — one border is cut' },
          { ipa: 'haɪ', label: 'One long vowel — both borders complete' },
        ],
      },
      {
        kind: 'compare',
        caption: 'All five, each one syllable.',
        items: [
          { ipa: 'keɪk', label: shortLabel('eɪ') },
          { ipa: 'baɪk', label: shortLabel('aɪ') },
          { ipa: 'bɔɪ', label: shortLabel('ɔɪ') },
          { ipa: 'ɡoʊ', label: shortLabel('oʊ') },
          { ipa: 'haʊs', label: shortLabel('aʊ') },
        ],
      },
    ],
    inventory: INV_DIPHTHONGS,
    quiz: { kind: 'word' },
  },

  {
    id: 'shared-lines',
    title: 'Shared lines',
    spec: '§4.1',
    lede: 'One line can serve several crossings.',
    blocks: [
      {
        kind: 'note',
        text: 'A single line may take part in more than one crossing, each a different consonant. This is what keeps heavy clusters compact.',
      },
      {
        kind: 'glyph',
        ipa: 'stɹɛŋθ',
        caption: 'strength — five consonants on one circle, sharing lines between them.',
        accent: ONLY('line'),
      },
      {
        kind: 'note',
        text: 'A shared line can only carry a displaced mark or a run of dots if they apply to *both* of its consonants. Otherwise the mark moves to a line the consonant does not share.',
      },
    ],
    inventory: INV_DIPHTHONGS,
    quiz: { kind: 'word' },
  },

  {
    id: 'empty-syllables',
    title: 'Consonant carriers',
    spec: '§3',
    lede: 'A solid disc is a syllable with no vowel.',
    blocks: [
      {
        kind: 'note',
        text: 'When a syllable is too crowded to draw, some of its edge consonants move onto an extra circle with no vowel at all. Both circles are filled — a solid disc with the inner circle showing as a white ring.',
      },
      {
        kind: 'glyph',
        // Both real vowels here are unfilled, so the solid carrier disc reads
        // unmistakably against them.
        ipa: 'nə.ɡlɛkt',
        caption:
          'neglect. Two syllables, but three circles: the g has moved off a crowded second syllable onto the solid carrier in the middle.',
      },
      {
        kind: 'note',
        text: 'Both circles filled is unambiguous, because a real vowel never fills both. Only consonants at the edges may move: from the front of a syllable onto a circle before it, from the back onto one after. In waltz the s or the ts may move, but never the l on its own.',
      },
    ],
    inventory: INV_DIPHTHONGS,
    quiz: { kind: 'word' },
  },

  {
    id: 'capstone',
    title: 'Reading a word end to end',
    spec: '§7',
    lede: 'Everything at once.',
    blocks: [
      {
        kind: 'note',
        text: 'Three circles, so three syllables. Start at the one nothing covers and read each circle clockwise from twelve.',
      },
      {
        kind: 'glyph',
        ipa: 'kəm.pæn.jən',
        caption: 'companion.',
        startIndicator: true,
      },
      {
        kind: 'note',
        text: 'Circle one: k — back of the tongue, stopped, no buzz; the a in about; m — both lips, through the nose. Circle two: p — both lips, stopped, no buzz; the a in cat; n — through the nose, drawn in a window through the fill. Circle three: y — middle of the tongue, glided; the a in about; n again. Everything in this circle buzzes, so there are no dots anywhere.',
      },
      {
        kind: 'note',
        text: 'That is the whole system. The quiz below draws on all of it.',
      },
    ],
    inventory: INV_DIPHTHONGS,
    quiz: { kind: 'word' },
  },

  {
    id: 'alphabet',
    title: 'The alphabet, all at once',
    spec: '§4, §5',
    lede: 'Every English letter and spelling, next to the glyph it makes.',
    blocks: [
      {
        kind: 'note',
        text: 'A reference rather than a lesson. Each consonant is shown riding the plain uh vowel, because a consonant needs a circle to sit on — ignore the circle and read the crossing.',
      },
      {
        kind: 'compare',
        caption: 'Single letters.',
        items: [
          { ipa: 'bə', label: shortLabel('b') },
          { ipa: 'pə', label: shortLabel('p') },
          { ipa: 'də', label: shortLabel('d') },
          { ipa: 'tə', label: shortLabel('t') },
          { ipa: 'ɡə', label: shortLabel('ɡ') },
          { ipa: 'kə', label: shortLabel('k') },
          { ipa: 'mə', label: shortLabel('m') },
          { ipa: 'nə', label: shortLabel('n') },
          { ipa: 'fə', label: shortLabel('f') },
          { ipa: 'və', label: shortLabel('v') },
          { ipa: 'sə', label: shortLabel('s') },
          { ipa: 'zə', label: shortLabel('z') },
          { ipa: 'hə', label: shortLabel('h') },
          { ipa: 'lə', label: shortLabel('l') },
          { ipa: 'ɹə', label: shortLabel('ɹ') },
          { ipa: 'jə', label: shortLabel('j') },
          { ipa: 'wə', label: shortLabel('w') },
        ],
      },
      {
        kind: 'note',
        text: 'The letters c, q and x have no glyph of their own: c is either a k or an s, q is k plus w, x is k plus s.',
      },
      {
        kind: 'compare',
        caption: 'Two-letter spellings. ch and j are two crossings, not one.',
        items: [
          { ipa: 'θə', label: shortLabel('θ') },
          { ipa: 'ðə', label: shortLabel('ð') },
          { ipa: 'ʃə', label: shortLabel('ʃ') },
          { ipa: 'ʒə', label: shortLabel('ʒ') },
          { ipa: 'ŋə', label: shortLabel('ŋ') },
          { ipa: 'tʃə', label: shortLabel('tʃ') },
          { ipa: 'dʒə', label: shortLabel('dʒ') },
        ],
      },
      {
        kind: 'compare',
        caption: 'Short vowels — one circle each.',
        items: [
          { ipa: 'æ', label: shortLabel('æ') },
          { ipa: 'ɛ', label: shortLabel('ɛ') },
          { ipa: 'ɪ', label: shortLabel('ɪ') },
          { ipa: 'ɑ', label: shortLabel('ɑ') },
          { ipa: 'ʌ', label: shortLabel('ʌ') },
          { ipa: 'ə', label: shortLabel('ə') },
          { ipa: 'i', label: shortLabel('i') },
          { ipa: 'u', label: shortLabel('u') },
          { ipa: 'ʊ', label: shortLabel('ʊ') },
          { ipa: 'ɔ', label: shortLabel('ɔ') },
        ],
      },
      {
        kind: 'compare',
        caption: 'Long vowels — two circles each, still one syllable.',
        items: [
          { ipa: 'eɪ', label: shortLabel('eɪ') },
          { ipa: 'aɪ', label: shortLabel('aɪ') },
          { ipa: 'ɔɪ', label: shortLabel('ɔɪ') },
          { ipa: 'oʊ', label: shortLabel('oʊ') },
          { ipa: 'aʊ', label: shortLabel('aʊ') },
        ],
      },
      {
        kind: 'note',
        text: 'One glyph per sound, however it happens to be spelled: the f of fish and the ph of phone are the same drawing, and so are the c of cat and the k of kite.',
      },
    ],
    inventory: INV_DIPHTHONGS,
    quiz: { kind: 'word' },
  },
]

export function lessonById(id: string): Lesson | undefined {
  return LESSONS.find((l) => l.id === id)
}

export function lessonIndex(id: string): number {
  return LESSONS.findIndex((l) => l.id === id)
}
