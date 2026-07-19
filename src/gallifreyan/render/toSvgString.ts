import type { Circle } from '../layout/geom'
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
  for (const f of scene.fills) {
    if (f.clipTo) grow(f.clipTo.cx, f.clipTo.cy, f.clipTo.r)
    else grow(f.cx, f.cy, f.r)
  }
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
 * Render layered scenes to SVG.
 *
 * Within a layer (SPEC §6 occlusion windows): fills are drawn masked so that
 * strokes crossing them become negative-space bands and filled marks get
 * annular windows; strokes never paint over same/earlier-layer fills; filled
 * marks draw on top.
 *
 * Across layers (SPEC §2 word chaining): layer i is a syllable circle; every
 * layer after the first is erased wherever an earlier layer's outer disc
 * (given in `discs`) covers it, so the first syllable is unobstructed.
 * Earlier-layer strokes paint over later-layer fills (with a window band cut
 * beneath them so they stay readable).
 */
export function renderLayers(
  layers: Scene[],
  discs: Circle[],
  opts: RenderOptions = {},
): string {
  const strokeWidth = opts.strokeWidth ?? 3
  const padding = opts.padding ?? 8
  const prefix = opts.idPrefix ?? 'g'

  const merged: Scene = {
    fills: layers.flatMap((l) => l.fills),
    strokes: layers.flatMap((l) => l.strokes),
    marks: layers.flatMap((l) => l.marks),
  }
  const b = sceneBounds(merged, padding)
  const width = b.maxX - b.minX
  const height = b.maxY - b.minY

  const bandWidth = strokeWidth * 3
  const windowGap = strokeWidth * 1.5
  const eraseGap = strokeWidth * 1.5
  const full = `<rect x="${b.minX}" y="${b.minY}" width="${width}" height="${height}" fill="white"/>`

  const defs: string[] = []
  const body: string[] = []

  layers.forEach((layer, li) => {
    // Erase mask: this layer disappears under every earlier syllable disc.
    let groupOpen = '<g>'
    if (li > 0) {
      const erase = discs
        .slice(0, li)
        .map((d) => `<circle cx="${d.cx}" cy="${d.cy}" r="${d.r + eraseGap}" fill="black"/>`)
        .join('')
      defs.push(`<mask id="${prefix}-erase-${li}">${full}${erase}</mask>`)
      groupOpen = `<g mask="url(#${prefix}-erase-${li})">`
    }
    body.push(groupOpen)

    // Fills: negative (vowel-structural) strokes cut their exact path — a
    // white line with no halo; consonant strokes cut a wider window band and
    // are then drawn black through it; filled marks get annular windows.
    const occluders = layers.slice(0, li + 1)
    layer.fills.forEach((f, fi) => {
      const cuts: string[] = []
      for (const hole of f.holes ?? []) {
        cuts.push(`<circle cx="${hole.cx}" cy="${hole.cy}" r="${hole.r}" fill="black"/>`)
      }
      for (const l of occluders) {
        for (const s of l.strokes) {
          const width = s.negative ? strokeWidth : bandWidth
          cuts.push(strokeShape(s, `stroke="black" stroke-width="${width}"`))
        }
        for (const m of l.marks) {
          cuts.push(markShape(m, 'black', windowGap))
        }
      }
      const id = `${prefix}-fill-${li}-${fi}`
      const base = f.clipTo
        ? `<circle cx="${f.clipTo.cx}" cy="${f.clipTo.cy}" r="${f.clipTo.r}" fill="white"/>`
        : full
      defs.push(`<mask id="${id}">${base}${cuts.join('')}</mask>`)
      body.push(
        `<circle cx="${f.cx}" cy="${f.cy}" r="${f.r}" fill="black" mask="url(#${id})"/>`,
      )
    })

    // Negative strokes never paint over filled regions — but hole interiors
    // are white background, so strokes invert back to black there.
    const fillCuts = occluders
      .flatMap((l) => l.fills)
      .map(
        (f) =>
          `<circle cx="${f.cx}" cy="${f.cy}" r="${f.r}" fill="black"/>` +
          (f.holes ?? [])
            .map((h) => `<circle cx="${h.cx}" cy="${h.cy}" r="${h.r}" fill="white"/>`)
            .join(''),
      )
      .join('')
    const strokeAttrs = `stroke="black" stroke-width="${strokeWidth}" stroke-linecap="round"`
    const negatives = layer.strokes.filter((s) => s.negative)
    const positives = layer.strokes.filter((s) => !s.negative)
    if (fillCuts && negatives.length > 0) {
      defs.push(`<mask id="${prefix}-strokes-${li}">${full}${fillCuts}</mask>`)
      body.push(`<g mask="url(#${prefix}-strokes-${li})">`)
    } else {
      body.push('<g>')
    }
    for (const s of negatives) body.push(strokeShape(s, strokeAttrs))
    body.push('</g>')
    for (const s of positives) body.push(strokeShape(s, strokeAttrs))

    for (const m of layer.marks) body.push(markShape(m, 'black'))
    body.push('</g>')
  })

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.minX} ${b.minY} ${width} ${height}">` +
    `<defs>${defs.join('')}</defs>` +
    body.join('') +
    `</svg>`
  )
}

/** Render a single scene (one syllable or a chart cell). */
export function sceneToSvg(scene: Scene, opts: RenderOptions = {}): string {
  return renderLayers([scene], [], opts)
}
