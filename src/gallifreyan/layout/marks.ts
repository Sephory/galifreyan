import type { Consonant } from '../types'
import { Segment, Vec, dist } from './geom'
import type { Rng } from './rng'
import type { ConsonantGeometry } from './consonantTemplates'
import type { Scene } from './sceneTypes'
import { SMALL_DOT_R } from './vowelFrame'

/** Mark sizes in scene units (outer radius = 100). SPEC leaves these to us. */
export const MANNER_DOT_R = 6
export const MANNER_CIRCLE_R = 10
export const PLOSIVE_CIRCLE_R = 7

interface HalfLine {
  from: Vec
  dir: Vec
  length: number
}

/** The two half-lines of a segment on either side of the intersection. */
function halfLines(line: Segment, X: Vec): HalfLine[] {
  const ends: Vec[] = [
    { x: line.x1, y: line.y1 },
    { x: line.x2, y: line.y2 },
  ]
  return ends.map((end) => {
    const length = dist(X, end)
    return {
      from: X,
      dir: length < 1e-6 ? { x: 1, y: 0 } : { x: (end.x - X.x) / length, y: (end.y - X.y) / length },
      length,
    }
  })
}

/**
 * Half-lines a displaced mark may sit on. SPEC §4.1: a shared line carries a
 * mark only if it applies to both consonants — this renderer never marks
 * shared lines, so only the consonant's own (unshared) line qualifies.
 */
function markableHalves(geometry: ConsonantGeometry): HalfLine[] {
  const lines =
    geometry.sharedIndex === null
      ? geometry.lines
      : [geometry.lines[geometry.sharedIndex === 0 ? 1 : 0]]
  return lines
    .flatMap((line) => halfLines(line, geometry.intersection))
    .sort((a, b) => b.length - a.length)
}

function pointAt(h: HalfLine, t: number): Vec {
  return { x: h.from.x + h.dir.x * t, y: h.from.y + h.dir.y * t }
}

/**
 * Add the manner mark (SPEC §4.3) and voiceless dots (§4.4) for one consonant.
 * Marks sit at the intersection except plosive and nasal, which are
 * deliberately displaced along a line.
 */
export function addConsonantMarks(
  scene: Scene,
  consonant: Consonant,
  geometry: ConsonantGeometry,
  rng: Rng,
): void {
  const X = geometry.intersection

  switch (consonant.manner) {
    case 'plosive': {
      const h = markableHalves(geometry)[0]
      const t = h.length * (0.35 + rng() * 0.3)
      const p = pointAt(h, Math.max(t, PLOSIVE_CIRCLE_R * 2))
      scene.strokes.push({ kind: 'circle', cx: p.x, cy: p.y, r: PLOSIVE_CIRCLE_R })
      break
    }
    case 'nasal': {
      const h = markableHalves(geometry)[0]
      const t = h.length * (0.35 + rng() * 0.3)
      const p = pointAt(h, Math.max(t, MANNER_DOT_R * 2.5))
      scene.marks.push({ kind: 'dot', cx: p.x, cy: p.y, r: MANNER_DOT_R })
      break
    }
    case 'trill':
      scene.marks.push({ kind: 'dot', cx: X.x, cy: X.y, r: MANNER_DOT_R })
      break
    case 'tap': {
      const h = halfLines(geometry.lines[0], X)[0]
      scene.marks.push({
        kind: 'halfDot',
        cx: X.x,
        cy: X.y,
        r: MANNER_DOT_R,
        angle: Math.atan2(h.dir.y, h.dir.x),
      })
      break
    }
    case 'fricative':
      break
    case 'approximant':
      scene.strokes.push({ kind: 'circle', cx: X.x, cy: X.y, r: MANNER_CIRCLE_R })
      break
    case 'lateral': {
      const h = halfLines(geometry.lines[0], X)[0]
      const base = Math.atan2(h.dir.y, h.dir.x)
      scene.strokes.push({
        kind: 'arc',
        cx: X.x,
        cy: X.y,
        r: MANNER_CIRCLE_R,
        startAngle: base,
        endAngle: base + Math.PI,
      })
      break
    }
  }

  if (!consonant.voiced) {
    // Three dots alongside a markable half — the second-longest when there is
    // one, keeping them away from a displaced plosive/nasal mark.
    const halves = markableHalves(geometry)
    const h = halves[1] ?? halves[0]
    const along = h.length * (0.35 + rng() * 0.25)
    const normal = { x: -h.dir.y, y: h.dir.x }
    const offset = SMALL_DOT_R * 2.4
    const spacing = SMALL_DOT_R * 3
    for (const k of [-1, 0, 1]) {
      const p = pointAt(h, along + k * spacing)
      scene.marks.push({
        kind: 'dot',
        cx: p.x + normal.x * offset,
        cy: p.y + normal.y * offset,
        r: SMALL_DOT_R,
      })
    }
  }
}
