import type { Place } from '../types'
import {
  Circle,
  Segment,
  Vec,
  dist,
  isInside,
  segmentCircleCrossings,
  segmentIntersection,
} from './geom'
import {
  ConsonantGeometry,
  EndpointSpec,
  PLACE_TEMPLATES,
} from './consonantTemplates'
import type { VowelFrame } from './vowelFrame'

const EPS = 0.5

function onCircle(p: Vec, c: Circle): boolean {
  return Math.abs(dist(p, { x: c.cx, y: c.cy }) - c.r) < EPS
}

function endpointsOf(s: Segment): [Vec, Vec] {
  return [
    { x: s.x1, y: s.y1 },
    { x: s.x2, y: s.y2 },
  ]
}

export interface ValidationIssue {
  rule: string
  detail: string
}

function checkEndpoint(
  spec: EndpointSpec,
  p: Vec,
  frame: VowelFrame,
  issues: ValidationIssue[],
): void {
  if (spec === 'outer') {
    if (!onCircle(p, frame.outer)) {
      issues.push({ rule: 'endpoint-outer', detail: `endpoint not on outer circle` })
    }
  } else {
    if (!onCircle(p, frame.inner)) {
      issues.push({ rule: 'endpoint-inner', detail: `endpoint not on inner circle` })
    }
  }
}

/**
 * Check a built consonant against its SPEC §4.2 place row: endpoint
 * connections, traversal counts, and intersection region.
 */
export function validateConsonant(
  place: Place,
  geometry: ConsonantGeometry,
  frame: VowelFrame,
): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const template = PLACE_TEMPLATES[place]

  template.lines.forEach((lineTemplate, i) => {
    const line = geometry.lines[i]
    const [a, b] = endpointsOf(line)
    if (lineTemplate.a === 'chord') {
      checkEndpoint('chord', a, frame, issues)
      checkEndpoint('chord', b, frame, issues)
      if (segmentCircleCrossings(line, frame.inner) !== 0) {
        issues.push({ rule: 'chord-crossings', detail: `line ${i} chord re-crosses inner` })
      }
    } else {
      checkEndpoint(lineTemplate.a, a, frame, issues)
      checkEndpoint(lineTemplate.b, b, frame, issues)
      const crossings = segmentCircleCrossings(line, frame.inner)
      const expected = lineTemplate.traverse === 'must' ? (lineTemplate.b === 'inner-far' ? 1 : 2) : 0
      if (crossings !== expected) {
        issues.push({
          rule: 'traversal',
          detail: `line ${i} crosses inner ${crossings}× (expected ${expected})`,
        })
      }
    }
  })

  const X = segmentIntersection(geometry.lines[0], geometry.lines[1])
  if (!X) {
    issues.push({ rule: 'intersection', detail: 'lines do not intersect within their spans' })
    return issues
  }
  if (dist(X, geometry.intersection) > 2) {
    issues.push({ rule: 'intersection', detail: 'stored intersection differs from actual' })
  }
  const inInner = isInside(frame.inner, X, 1)
  if (template.intersection === 'inner' && !inInner) {
    issues.push({ rule: 'region', detail: 'intersection should be inside the inner circle' })
  }
  if (template.intersection === 'ring' && inInner) {
    issues.push({ rule: 'region', detail: 'intersection should be in the ring' })
  }
  if (!isInside(frame.outer, X, 1)) {
    issues.push({ rule: 'region', detail: 'intersection outside the outer circle' })
  }
  return issues
}
