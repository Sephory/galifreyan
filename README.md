# Gallifreyan Canvas

A web app that renders words in a phonemic circular writing system (inspired by
Doctor Who's Gallifreyan) and lets you arrange them on an infinite
[tldraw](https://tldraw.dev) canvas.

The writing system itself is specified in **[SPEC.md](SPEC.md)** — each syllable
is a circle whose geometry *is* the vowel, consonants are pairs of lines whose
topology encodes place of articulation, and words chain by overlap. The
reference images are `Galifreyan.png` (the full IPA chart plus the sample word
*companion*) and `Companion.png` (the same word with the start-angle
indicator).

## Running

```sh
npm install
npm run dev        # open the printed URL
npm test           # vitest suite (tokenizer, templates, layout invariants)
```

Useful URLs:

- `/?generator` — standalone generator (the default view): type a word, see it
  big, download the SVG — no canvas. Supports prefill via
  `/?generator&ipa=kəm.pæn.jən`.
- `/?learn` — guided lessons that introduce the script one concept at a time,
  mostly by demonstration; `/?learn=<id>` opens a single lesson (e.g.
  `/?learn=backness`). See "Learn module" below.
- `/?guess` — guessing game: a random word is drawn and you name it.
- `/?gallery` — dev gallery: every vowel and consonant rendered next to the
  reference chart.
- `/?demo=kəm.pæn.jən` — drops a word onto an empty canvas (handy for smoke
  tests and sharing).

## Using the app

Type an **English word** and hit *Transcribe* — it's looked up in the CMU
pronouncing dictionary, syllabified (maximal onset, with stressed lax vowels
keeping a coda), and converted to dotted IPA, which appears in an editable
field with a live preview. Or switch to **IPA** mode and type dotted IPA
directly (e.g. `kəm.pæn.jən`). *Add to canvas* places the word as a shape you
can move, resize (aspect-locked), and export via tldraw's SVG/PNG export.

The **Start indicator** checkbox adds the optional start-angle tick (SPEC §3)
at 12 o'clock of the first circle; it is off by default, which also frees the
layout from reserving that zone.

Words render deterministically: the same IPA always produces the same glyph
(seeded from the IPA string).

## Architecture

```
src/gallifreyan/          framework-agnostic engine (no React)
  ipa/                    IPA tables + tokenizer  (string → Word model)
  english/                CMUdict lookup, syllabifier, ARPAbet → IPA
  layout/                 Word model → geometric scene graph
    vowelFrame.ts           SPEC §5: circle pair + fills = the vowel
    consonantTemplates.ts   SPEC §4.2: the 11 place-of-articulation templates
    marks.ts                SPEC §4.3–4.4: manner marks, voiceless dots
    clearance.ts            spacing rules between marks, lines, and circles
    layoutSyllable.ts       clockwise slot assignment from 12 o'clock
    layoutWord.ts           chaining, diphthong split, start indicator
    validate.ts             topological invariant checks
  render/toSvgString.ts   scene graph → SVG (occlusion-window masks, SPEC §6)
src/canvas/               tldraw integration (custom shape, input panel)
src/learn/                the guided lessons (see below)
src/guess/                the guessing game + its curated word list
```

The geometry is topological, not angular: templates construct line pairs by
aimed seeded sampling and every consonant is verified against the SPEC's
invariants (endpoint connections, inner-circle traversal counts, intersection
region) before it is accepted. Lines of different consonants never cross —
every intersection in a syllable is a consonant — and dense clusters are
laid out with shared lines (SPEC §4.1): several consonants can ride one
"rail" chord or reuse a disc-crossing line, with displaced manner marks and
voiceless dots always kept on a line unique to their consonant.

Layout quality is clearance-driven: marks (plosive circles, nasal dots,
voiceless triplets, the vowel's third circle and rounding dots) scan
deterministic candidate grids and take a spot that clears all other ink,
lines keep near-miss spacing away from their endpoints, and intersections
that carry at-intersection marks reserve room for them. A syllable retries
with fresh seeded draws until those clearances hold, relaxing them in two
graduated steps only when the restart budget runs low — so pathological
clusters still render instead of failing. Filled vowel circles draw a
never-masked boundary stroke (SPEC §6), so line ends and occlusion windows
stop cleanly at the silhouette.

## Learn module

`/?learn` is a sequence of short lessons that introduce the script one concept
at a time, leading with engine-rendered glyphs rather than prose.

The renderer targets the full IPA (SPEC §8), but the lessons teach **English
only**, addressed to someone who knows letters and no phonetics: every sound is
introduced by the letters that spell it and a word to hear it in ("the *th* in
*thin*"), articulatory terms appear only as a parenthetical after a plain
description, and quiz options are English anchors rather than IPA symbols. The
opening lesson makes the letters-vs-sounds gap explicit rather than papering
over it, and `?learn=alphabet` is a reference chart of every letter and spelling
beside its glyph.

The sequence reorders SPEC.md twice, both times because of what a learner can
hold onto: vowels come before consonants (the vowel *is* the frame consonants
are drawn onto), and manner comes before place (English has no bilabial
fricative, so the place lessons cannot be taught fricative-only — but manner and
voicing can be taught entirely on alveolar sounds, where the lines stay put and
only the mark changes).

```
src/learn/lessons.ts      the ordered lesson content (the thing to edit)
  english.ts              the English phoneme set, its spellings, and soundLabel
  lessonTypes.ts          Block / Inventory / Quiz data model
  inventory.ts            what a lesson is allowed to show
  quizHelpers.ts          seeded multiple-choice generators
  labels.ts               plain-English feature names (technical term in parens)
  wordPool.ts             GUESS_WORDS transcribed once, filtered per lesson
  LearnPage.tsx           index + lesson view; LessonGlyph / LessonQuiz
```

Two things keep the content honest, both enforced by `test/learn.test.ts`:

- Every lesson carries the **inventory** a learner has met by the end of it,
  and the inventories only ever widen. A lesson's own glyphs and its quiz draws
  are both checked against it, so no lesson can lean on a concept the sequence
  has not introduced yet. Word quizzes filter the shared word list by that same
  inventory rather than by a hand-maintained list.
  - `Inventory.phonemes` pins every lesson to `ENGLISH_PHONEMES`. The feature
    lists cannot express that subset on their own — `bilabial` admits /β/
    alongside /p b m/ — so the allowlist is what keeps the course English, and
    the tests assert no inventory escapes it.
  - `Lesson.preview` is the one deliberate exemption from the chain: the opening
    lesson shows whole words nobody can decode yet, on purpose, so it is skipped
    when monotonicity is checked instead of forcing every later lesson wide.
- Lessons highlight one feature at a time via `RenderOptions.accent` /
  `accentTags` / `dim`, which paint scene nodes by their `NodeTag`
  (`outer`, `inner`, `third`, `rounding`, `line`, `manner`, `voicing`, `tick`).
  Tags never appear in default output. The tests assert that every tag a lesson
  accents actually exists in the glyph it accents.

## Known limitations

- One word at a time; sentence layout is an open design area (SPEC §9).
- Stress, tone, and length are unwritten (SPEC §9).
- Words not in CMUdict need manual IPA.
- The start-angle indicator is off by default (toggle in the input panel);
  even when enabled, extremely dense syllables may omit it when no line-free
  zone survives at 12 o'clock.
