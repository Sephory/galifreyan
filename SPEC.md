# Gallifreyan Writing System — Specification

A phonemic circular script based on the International Phonetic Alphabet (IPA).
Text is written as sound, not spelling: each syllable is a circle, each word is a
chain of overlapping syllable circles, and every phoneme is built from a small
set of geometric attributes rather than a memorized glyph inventory.

This document is the implementation reference for a renderer (target output:
SVG; implementation language not yet chosen). The authoritative visual
references are `Galifreyan.png`, which contains the full consonant and vowel
charts and the sample word *companion*, and `Companion.png`, the same word
with the optional start-angle indicator (§3).

---

## 1. Anatomy and terminology

Every syllable circle has the same skeleton:

- **Outer circle** — the syllable's boundary.
- **Inner circle** — a second circle placed relative to the outer one.
- **Ring** — the annular region between outer and inner circle.

The outer and inner circles do double duty: **they are simultaneously the
vowel glyph**. A syllable circle *is* its vowel — the inner circle's position,
the fill state, and an optional third circle encode the vowel (§5) — and the
consonant lines are drawn onto that same two-circle frame. The vowel is not a
separate glyph nested inside the inner circle.
- **Lines** — straight segments inside the syllable circle. Consonants are made
  of lines (§4).
- **Marks** — small circles, dots, half circles, and dot-triplets attached to
  lines or circles, encoding manner of articulation, voicing, and rounding.

The chart in `Galifreyan.png` annotates line attributes with colored dots.
These colors are a legend only — they are never drawn in real text:

| Color  | Meaning                                                        |
| ------ | -------------------------------------------------------------- |
| Red    | Line endpoint connects to the **outer circle**                 |
| Green  | Line endpoint connects to the **inner circle**                 |
| Yellow | Line **passes through** the inner circle (crosses its boundary)|
| Blue   | **Intersection point** of the consonant's two lines; whether it falls in the ring or inside the inner circle is significant |

## 2. Words

- A word is a **chain of overlapping syllable circles**, one circle per
  syllable (§3).
- **Overlap encodes reading order.** The first syllable of a word is the
  **unobstructed** circle (drawn fully on top); each subsequent syllable is
  layered *underneath* its predecessor. Words are simple chains — a syllable
  overlaps at most its predecessor and successor.
- Because order is carried by the overlap itself, the chain's spatial direction
  is free: left to right, right to left, top to bottom, along an arc, around a
  circle — all are valid. In the sample word the chain happens to run left to
  right.
- **Sentence and multi-word layout is not yet designed** (open area, §9).

## 3. Syllables

- One circle per syllable, using standard dictionary syllabification.
  There is no upper limit on consonants per syllable — a heavy cluster simply
  contributes more lines. (Exception: a syllable containing a diphthong spans
  two chained circles, one per vowel quality — §5.5.)
- **Reading order within a circle** is angular: reading starts at
  **12 o'clock** and proceeds **clockwise**. A consonant's angular position is
  the position of its **line intersection** — displaced marks (plosive
  circles, nasal dots, voiceless dots) may sit elsewhere along the lines and
  do not affect ordering. (Verified against the sample word: in all three
  circles of *companion* the intersections read in clockwise order, e.g. the
  final /n/ of /jən/ sits just shy of 12 so the clockwise sweep reaches it
  last.)
- **The vowel's position in the sequence is not written.** The vowel is the
  circle frame itself (§1) and has no slot in the angular sweep; the reader
  places it within the consonant sequence by **phonotactics** — the plausible
  onset/coda split of the syllable's consonants.
  - **Start-angle indicator** (optional): a short line extending from the
    edge of the outer circle toward the center, touching **no other lines or
    circles** — that isolation is what distinguishes it from consonant lines,
    which always connect to a circle or cross another line. It marks the
    12 o'clock reading origin explicitly (see `Companion.png`, where it sits
    on the word's first circle and orients the whole chain). Without it, the
    reader relies on the circle's apparent orientation.
- **Vowel-only syllables** (no onset or coda) are simply a syllable circle
  with no consonant lines — since the circle pair itself is the vowel glyph
  (§1, §5), nothing else is needed.
- **Empty (consonant-carrier) syllables.** When a syllable carries more
  consonants than can be rendered legibly on a single circle, the overflow
  consonants move into an **empty syllable** — a syllable circle with **no
  vowel**, marked by filling **both** the outer and inner circle (a solid
  disc). Both-filled is unambiguous: a real vowel never fills both (§5.3), so a
  solid circle reads as "consonants only, no vowel here." The carried
  consonants are drawn on it exactly as on any circle — clockwise from
  12 o'clock (§4) — showing through occlusion windows in the fill (§6). It
  bears no third circle and no vowel marks. Because the disc is solid, the
  **inner circle is drawn as a white (negative) ring** so it stays
  identifiable against the fill (§6); it is simply **contained** (an empty
  syllable has no backness, so its exact position is a free aesthetic choice).
  - **What may move, and where.** Only consonants at the **edges** of the
    original syllable move, and they keep their reading order: a **prefix of
    the onset** (from the front) moves into an empty circle inserted **before**
    the syllable; a **suffix of the coda** (from the back) into an empty circle
    inserted **after** it. Interior consonants never move. In /wɔlts/ (onset
    /w/, coda /l t s/) a renderer may carry off /s/, or /ts/, or /w/ — but
    never /l/ alone.
  - The empty circles **chain like any other syllable** (§2): the before-circle
    is read first, then the main syllable, then the after-circle, which
    reproduces the original phoneme order across the chain. Empty syllables are
    a rendering fallback, not a spelling choice — a renderer moves as few
    consonants as it must, and only when a syllable will not otherwise fit.

## 4. Consonants

### 4.1 Structure

A consonant is a **pair of lines** and their **intersection point**:

- The consonant's identity as a unit is anchored at the intersection: each
  consonant corresponds to exactly one marked (or deliberately unmarked)
  intersection, and the two lines meeting there are its pair.
- **Lines may be shared** between consonants in the same syllable. A single
  line can participate in several intersections, each intersection being a
  different consonant. This is what keeps clusters compact.
- **Every intersection is a consonant.** Lines must not cross incidentally: a
  crossing between two lines always reads as a consonant (an unmarked one
  reads as a fricative). A renderer must lay lines out so that the only
  intersections are the intended ones.
- **Marks on shared lines:** a shared line may carry a displaced manner mark
  (plosive circle, nasal dot) or voiceless dots only if the mark applies to
  **both** consonants the line participates in; otherwise the mark must go on
  a line unique to its consonant.

### 4.2 Place of articulation

Place is encoded by the **attributes of the two lines**: where each line's
endpoints connect (outer circle vs inner circle), whether it passes through the
inner circle, and where the intersection falls (ring vs inside the inner
circle). Angles and exact positions are otherwise free — the encoding is
topological, not angular.

The system has an elegant physical logic: the outer circle is the lips, the
inner circle the throat. Front-of-mouth sounds live entirely at the outer
circle; the lines migrate inward as articulation moves back, until glottal
sounds live entirely on the inner circle.

The eleven places, as transcribed from the chart header glyphs
(O = endpoint on outer circle, I = endpoint on inner circle, "traversing"
= passes through the inner circle):

| Place        | Line 1              | Line 2              | Intersection      |
| ------------ | ------------------- | ------------------- | ----------------- |
| Bilabial     | O–O, stays in ring  | O–O, stays in ring  | ring              |
| Labiodental  | O–O, stays in ring  | O–I                 | ring              |
| Dental       | O–I                 | O–I                 | ring              |
| Alveolar     | O–O, stays in ring  | O–I, traversing (enters the boundary, ends on the far side) | ring |
| Postalveolar | O–I, traversing     | O–I, traversing     | ring              |
| Retroflex    | O–O, traversing     | O–O, traversing     | ring              |
| Palatal      | O–O, traversing     | O–O, traversing     | inside inner      |
| Velar        | O–O, traversing     | I–I                 | inside inner      |
| Uvular       | O–I, traversing     | O–I, traversing     | inside inner      |
| Pharyngeal   | O–I, traversing     | I–I                 | inside inner      |
| Glottal      | I–I                 | I–I                 | inside inner      |

Confirmed reference descriptions (author's own wording):

- **Bilabial** — both ends of both lines connect at the outer circle; lines do
  *not* cross the inner circle; lines intersect in the ring.
- **Alveolar** — line 1 connects to the outer circle at both ends and does not
  cross the inner circle. Line 2 connects to the outer circle on one end,
  passes through the inner circle, and ends on the inner circle. Lines
  intersect in the ring.
- **Retroflex / Palatal** — both lines connect to the outer circle on both
  ends and pass through the inner circle. The only distinction is that the
  intersection is in the ring for Retroflex and inside the inner circle for
  Palatal.

### 4.3 Manner of articulation

Manner is a mark associated with the consonant's intersection. All marks sit
**at the intersection point**, with two deliberate exceptions — plosive and
nasal — whose marks are explicitly *not* at the intersection (they sit along
one of the consonant's lines instead). That displacement is itself the
distinguishing feature (it is what separates plosive's circle from
approximant's, and nasal's dot from trill's).

| Manner              | Mark                                                    |
| ------------------- | ------------------------------------------------------- |
| Plosive             | Small open circle threaded on a line, **away from** the intersection |
| Nasal               | Filled dot on a line, **away from** the intersection    |
| Trill               | Filled dot **at** the intersection                      |
| Tap / Flap          | Half-filled dot **at** the intersection                 |
| Fricative           | No mark (bare line pair)                                |
| Approximant         | Circle drawn **around** the intersection                |
| Lateral approximant | Half circle drawn **around** the intersection           |

### 4.4 Voicing

Consonants are **voiced by default**. A run of **three small dots along one of
the consonant's lines** marks it voiceless (p, t, k, s, f, …). The dots' position
along the line is free; adjacency to the line is what binds them to the
consonant.

(Note the deliberate reuse: three dots along a *line* = voiceless consonant;
three dots along the *inner circle's edge* = rounded vowel, §5.4. Location
disambiguates.)

## 5. Vowels

### 5.1 Structure

The vowel is written with the syllable's own circles — the syllable's outer
and inner circles **are** the vowel's outer and inner circles (§1). Up to
three circles participate:

- **Outer circle** — the syllable boundary.
- **Inner circle** — its *position* relative to the outer circle encodes
  backness.
- **Third circle** (optional) — a smaller circle intersecting the inner
  circle; its presence and fill contribute to height.

### 5.2 Backness (position of the inner circle)

| Backness | The inner circle is…                                    |
| -------- | ------------------------------------------------------- |
| Front    | **tangential** to the outer circle (touching it)        |
| Central  | fully **contained**, not touching                       |
| Back     | **intersecting** the outer circle (partially outside)   |

### 5.3 Height (fill state + third circle)

Only one circle is ever filled **in a vowel**. "Outer circle filled" fills the
outer circle **except the inner circle's interior**, which stays open —
producing the chart's donut (central), tangent-cutout (front), and crescent
(back) looks. (Filling **both** circles is reserved for the vowel-less empty
syllable of §3; that both-filled state is precisely what marks a circle as
carrying no vowel.)

| IPA row              | Fill                    | Third circle |
| -------------------- | ----------------------- | ------------ |
| Close (i, ɨ, u)      | outer circle filled     | none         |
| Near-close (ɪ, ʊ)    | outer circle filled     | unfilled     |
| Close-mid (e, ɘ, o)  | no fill                 | unfilled     |
| Mid (ə)              | no fill                 | none         |
| Open-mid (ɛ, ɜ, ɔ)   | no fill                 | filled       |
| Near-open (æ, ɐ)     | inner circle filled     | unfilled     |
| Open (a, ɑ)          | inner circle filled     | none         |

### 5.4 Rounding

A rounded vowel carries **three dots along the edge of the inner
circle** — anywhere along it, inside or outside. The mark is written **only
when needed to disambiguate** a rounded/unrounded pair that is otherwise
identical (i vs y, ɯ vs u, etc.).

### 5.5 Diphthongs

A diphthong is **two vowel qualities in sequence**, and since a syllable
circle can carry only one vowel, a diphthong-bearing syllable **splits into
two chained circles** — one per vowel quality, overlapping like any other
adjacent syllables in the word (§2). The syllable's consonants distribute onto
those circles around their respective vowel. No dedicated diphthong glyphs
exist.

Unlike ordinary chained syllables — where the earlier circle occludes the
later one's overlapped arc — a diphthong's **second circle keeps its full
border**: the part of its outline that the first circle overlaps is still
drawn, so the two halves read as interlocking circles rather than one hiding
behind the other. Only the border is completed; the interior overlap still
shows the first circle in front. Over a filled first circle the completing arc
is **subtracted** from the fill (true negative space, showing the background
through) rather than painted, so it holds up over any background, per §6.

## 6. Rendering rules

- **Occlusion windows.** Whenever a consonant's mark or line would be
  invisible against a filled shape, a **window of negative space** is cut out
  of the fill around it and the element is drawn through the window: a filled
  mark shows as black inside a white annulus (see the n's dot on the /æ/ disc
  in the sample word), and a consonant line crossing a fill shows as a black
  line inside a white band. This applies to consonant elements only — it
  keeps the script lossless under arbitrary overlap.
- **Vowel-structural circles over fills render as negative space.** The
  vowel's own circles (outer, inner, third) are not windowed; where they
  cross a filled region their stroke simply inverts to white at its exact
  width (e.g. a close vowel's inner circle appears as a white ring in the
  black disc).
- **Filled circles keep a stroked boundary.** A filled circle (and the hole a
  filled outer circle leaves at the inner circle) draws its boundary as a
  stroke that is **never masked or windowed**: line ends stop at the ring
  instead of poking past it, and occlusion windows notch the fill but leave
  the silhouette intact.
- **Word chaining** is rendered by z-order: each syllable circle is drawn
  beneath its predecessor, with the first syllable fully unobstructed (§2).
- **Geometric freedom.** Because the encoding is attribute-based, exact line
  angles, line lengths, mark sizes, and circle proportions are aesthetic
  choices, constrained only by the attributes that must remain legible:
  endpoint connections, boundary crossings, intersection region, mark
  placement (at vs away from an intersection), and the reading order from
  12 o'clock clockwise. A renderer may lay out lines for balance and
  beauty as long as those invariants hold. Numeric defaults (radii ratios,
  stroke widths, dot sizes) are a renderer implementation choice, to be fixed
  when the renderer is built.

## 7. Worked example: *companion*

/kəm.pæn.jən/ — three syllable circles, chained by overlap (drawn left to
right in the sample; the leftmost circle is unobstructed, so it is the start).

**Circle 1 — /kəm/**
- /k/: two lines with velar attributes; small open circle on a line away from
  their intersection (plosive); three dots along a line (voiceless).
- /ə/: the syllable's inner circle is contained and unfilled, with no third
  circle (mid central).
- /m/: filled dot on a line away from its intersection (nasal), on lines with
  bilabial attributes.

**Circle 2 — /pæn/**
- /p/: open circle on a line away from the intersection (plosive) + three
  voiceless dots; bilabial line attributes.
- /æ/: the syllable's inner circle filled (large black disc), tangential (front), with
  a small unfilled third circle on its edge (near-open).
- /n/: filled nasal dot on a line crossing the black disc — rendered inside an
  occlusion window (§6).

**Circle 3 — /jən/**
- /j/: circle around a line intersection (approximant); palatal attributes.
- /ə/: contained unfilled inner circle, no third circle.
- /n/: filled dot away from its intersection (nasal).
- No voiceless dots anywhere — every phoneme in this syllable is voiced.

## 8. Scope

The system targets the **full IPA inventory** — all eleven places and seven
manners of the consonant chart, and the complete vowel space — not just the
phonemes of English.

## 9. Open design areas

These are known gaps, deliberately not yet designed:

1. **Sentence / multi-word layout** — how words combine into larger text.
2. **Suprasegmentals** — stress, tone, and length are currently unwritten.
3. **Numeric geometry defaults** — radii ratios, stroke widths, and mark sizes
   to be fixed by the renderer.
