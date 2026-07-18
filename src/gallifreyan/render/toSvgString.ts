import type { MarkNode, Scene, StrokeNode } from '../layout/sceneTypes'

export interface RenderOptions {
  strokeWidth?: number
  padding?: number
  /** prefix for mask ids so multiple SVGs can coexist in one DOM */
  idPrefix?: string
}

interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

function sceneBounds(scene: Scene, padding: number): Bounds {
  const b: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  const grow = (x: number, y: number, r: number) => {
    b.minX = Math.min(b.minX, x - r)
    b.minY = Math.min(b.minY, y - r)
    b.maxX = Math.max(b.maxX, x + r)
    b.maxY = Math.max(b.maxY, y + r)
  }
  for (const f of scene.fills) grow(f.cx, f.cy, f.r)
  for (const s of scene.strokes) {
    if (s.kind === 'line') {
      grow(s.x1, s.y1, 0)
      grow(s.x2, s.y2, 0)
    } else {
      grow(s.cx, s.cy, s.r)
    }
  }
  for (const m of scene.marks) grow(m.cx, m.cy, m.r)
  b.minX -= padding
  b.minY -= padding
  b.maxX += padding
  b.maxY += padding
  return b
}

function arcPath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const x0 = cx + r * Math.cos(a0)
  const y0 = cy + r * Math.sin(a0)
  const x1 = cx + r * Math.cos(a1)
  const y1 = cy + r * Math.sin(a1)
  const sweep = ((a1 - a0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)
  const largeArc = sweep > Math.PI ? 1 : 0
  return `M ${x0} ${y0} A ${r} ${r} 0 ${largeArc} 1 ${x1} ${y1}`
}

function strokeShape(s: StrokeNode, attrs: string): string {
  switch (s.kind) {
    case 'circle':
      return `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="none" ${attrs}/>`
    case 'line':
      return `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" ${attrs}/>`
    case 'arc':
      return `<path d="${arcPath(s.cx, s.cy, s.r, s.startAngle, s.endAngle)}" fill="none" ${attrs}/>`
  }
}

function markShape(m: MarkNode, fill: string, extra = 0): string {
  if (m.kind === 'dot') {
    return `<circle cx="${m.cx}" cy="${m.cy}" r="${m.r + extra}" fill="${fill}"/>`
  }
  // halfDot: filled semicircle; the flat edge runs along `angle`
  const a0 = m.angle
  const a1 = m.angle + Math.PI
  const r = m.r + extra
  const x0 = m.cx + r * Math.cos(a0)
  const y0 = m.cy + r * Math.sin(a0)
  const x1 = m.cx + r * Math.cos(a1)
  const y1 = m.cy + r * Math.sin(a1)
  return `<path d="M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1} Z" fill="${fill}"/>`
}

/**
 * Render a scene to SVG implementing the SPEC §6 occlusion-window model:
 * fills first (masked to cut windows for strokes and marks that cross them),
 * then strokes (masked to never paint over fills), then filled marks on top.
 */
export function sceneToSvg(scene: Scene, opts: RenderOptions = {}): string {
  const strokeWidth = opts.strokeWidth ?? 3
  const padding = opts.padding ?? 8
  const prefix = opts.idPrefix ?? 'g'
  const b = sceneBounds(scene, padding)
  const width = b.maxX - b.minX
  const height = b.maxY - b.minY

  const bandWidth = strokeWidth * 3
  const windowGap = strokeWidth * 1.5
  const full = `<rect x="${b.minX}" y="${b.minY}" width="${width}" height="${height}" fill="white"/>`

  const defs: string[] = []

  // Per-fill masks: cut a band along every stroke and a window around every mark.
  scene.fills.forEach((_f, i) => {
    const cuts: string[] = []
    for (const s of scene.strokes) {
      cuts.push(strokeShape(s, `stroke="black" stroke-width="${bandWidth}"`))
    }
    for (const m of scene.marks) {
      cuts.push(markShape(m, 'black', windowGap))
    }
    defs.push(`<mask id="${prefix}-fill-${i}">${full}${cuts.join('')}</mask>`)
  })

  // Shared stroke mask: strokes never paint over filled discs.
  const fillCuts = scene.fills
    .map((f) => `<circle cx="${f.cx}" cy="${f.cy}" r="${f.r}" fill="black"/>`)
    .join('')
  defs.push(`<mask id="${prefix}-strokes">${full}${fillCuts}</mask>`)

  const body: string[] = []
  scene.fills.forEach((f, i) => {
    body.push(
      `<circle cx="${f.cx}" cy="${f.cy}" r="${f.r}" fill="black" mask="url(#${prefix}-fill-${i})"/>`,
    )
  })
  const strokeAttrs = `stroke="black" stroke-width="${strokeWidth}" stroke-linecap="round"`
  body.push(`<g mask="url(#${prefix}-strokes)">`)
  for (const s of scene.strokes) body.push(strokeShape(s, strokeAttrs))
  body.push('</g>')
  for (const m of scene.marks) body.push(markShape(m, 'black'))

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.minX} ${b.minY} ${width} ${height}">` +
    `<defs>${defs.join('')}</defs>` +
    body.join('') +
    `</svg>`
  )
}
