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
}

export type StrokeNode =
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }
  | {
      kind: 'arc'
      cx: number
      cy: number
      r: number
      /** math angles in radians; drawn clockwise from start to end */
      startAngle: number
      endAngle: number
    }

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
