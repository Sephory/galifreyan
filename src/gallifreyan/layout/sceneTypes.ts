/**
 * Scene graph consumed by the SVG renderer.
 *
 * Rendering model (implements SPEC §6 occlusion windows):
 * 1. `fills` (black discs) are drawn first, each masked so that every stroke
 *    crossing it becomes a negative-space band and every filled mark gets an
 *    annular window.
 * 2. `strokes` are drawn masked to never paint over any fill.
 * 3. `marks` (filled shapes) are drawn on top — a mark over a fill shows as
 *    black inside its white window.
 */

export interface DiscNode {
  kind: 'disc'
  cx: number
  cy: number
  r: number
  /** regions cut out of the fill (e.g. the inner circle's interior when the
   * outer circle is filled — SPEC §5.3: only one circle is ever filled) */
  holes?: Array<{ cx: number; cy: number; r: number }>
  /** the fill is confined to this circle (a back vowel's inner disc is
   * bounded by the outer circle — SPEC §5.2) */
  clipTo?: { cx: number; cy: number; r: number }
}

interface StrokeCommon {
  /**
   * Vowel-structural strokes (outer/inner/third circle) render in NEGATIVE
   * over fills: an exact-width white line, no halo, not drawn on top.
   * Non-negative strokes (consonant lines and stroked marks) get a window
   * band cut in the fill and are drawn black through it.
   */
  negative?: boolean
}

export type StrokeNode =
  | ({ kind: 'circle'; cx: number; cy: number; r: number } & StrokeCommon)
  | ({ kind: 'line'; x1: number; y1: number; x2: number; y2: number } & StrokeCommon)
  | ({
      kind: 'arc'
      cx: number
      cy: number
      r: number
      /** math angles in radians; drawn clockwise from start to end */
      startAngle: number
      endAngle: number
    } & StrokeCommon)

export type MarkNode =
  | { kind: 'dot'; cx: number; cy: number; r: number }
  | {
      kind: 'halfDot'
      cx: number
      cy: number
      r: number
      /** math angle of the flat edge */
      angle: number
    }

export interface Scene {
  fills: DiscNode[]
  strokes: StrokeNode[]
  marks: MarkNode[]
}

export function emptyScene(): Scene {
  return { fills: [], strokes: [], marks: [] }
}

export function mergeScenes(target: Scene, source: Scene): void {
  target.fills.push(...source.fills)
  target.strokes.push(...source.strokes)
  target.marks.push(...source.marks)
}
