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

- `/?generator` — standalone generator: type a word, see it big, download the
  SVG — no canvas. Supports prefill via `/?generator&ipa=kəm.pæn.jən`.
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

## Known limitations

- One word at a time; sentence layout is an open design area (SPEC §9).
- Stress, tone, and length are unwritten (SPEC §9).
- Words not in CMUdict need manual IPA.
- The start-angle indicator is off by default (toggle in the input panel);
  even when enabled, extremely dense syllables may omit it when no line-free
  zone survives at 12 o'clock.
