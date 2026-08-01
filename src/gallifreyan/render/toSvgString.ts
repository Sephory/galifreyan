import type { Circle } from '../layout/geom'
import type { DiscNode, MarkNode, NodeTag, Scene, StrokeNode } from '../layout/sceneTypes'

export interface RenderOptions {
  strokeWidth?: number
  padding?: number
  /** prefix for mask ids so multiple SVGs can coexist in one DOM */
  idPrefix?: string
  /**
   * Teaching mode (see `NodeTag`): nodes tagged with one of `accentTags` are
   * painted `accent` and everything else `dim`, so a lesson can point at the
   * one feature it is introducing. Omitting `accent` renders normally.
   */
  accent?: string
  accentTags?: NodeTag[]
  /** colour for un-accented nodes; defaults to black */
  dim?: string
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

/**
 * Boundary rims for a filled disc: a filled circle keeps a crisp stroke on
 * its silhouette that is never masked — line ends stop at the ring instead of
 * poking past it, and occlusion-window bands notch the fill but not its
 * boundary. Holes get rims too; a clipped fill (back vowel crescent) rims
 * both boundary arcs of the intersection region.
 */
/** The arc of circle `a` that lies inside circle `b`, as a stroke node. */
function arcInsideNode(
  a: { cx: number; cy: number; r: number },
  b: { cx: number; cy: number; r: number },
  d: number,
): Extract<StrokeNode, { kind: 'arc' }> {
  const toB = Math.atan2(b.cy - a.cy, b.cx - a.cx)
  const cos = (d * d + a.r * a.r - b.r * b.r) / (2 * d * a.r)
  const alpha = Math.acos(Math.max(-1, Math.min(1, cos)))
  return { kind: 'arc', cx: a.cx, cy: a.cy, r: a.r, startAngle: toB - alpha, endAngle: toB + alpha }
}

/** Stroke the arc of circle `a` that lies inside circle `b`. */
function arcInside(
  a: { cx: number; cy: number; r: number },
  b: { cx: number; cy: number; r: number },
  d: number,
  attrs: string,
): string {
  return strokeShape(arcInsideNode(a, b, d), attrs)
}

/**
 * `attrsFor` maps a node tag to stroke attributes: a hole's rim is the inner
 * circle's boundary and a clip's closing arc is the outer circle's, so each
 * rim must paint as the feature it actually traces, not as the disc's.
 */
function fillRims(f: DiscNode, attrsFor: (tag?: NodeTag) => string): string[] {
  const rims: string[] = []
  const attrs = attrsFor(f.tag)
  const clip = f.clipTo
  let clipped = false
  if (clip) {
    const d = Math.hypot(f.cx - clip.cx, f.cy - clip.cy)
    if (d + f.r > clip.r) {
      clipped = true
      // Boundary of the intersection region: the fill circle's arc inside
      // the clip circle plus the clip circle's arc closing the region.
      rims.push(arcInside(f, clip, d, attrs))
      rims.push(arcInside(clip, f, d, attrsFor(clip.tag ?? f.tag)))
    }
  }
  if (!clipped) {
    rims.push(`<circle cx="${f.cx}" cy="${f.cy}" r="${f.r}" fill="none" ${attrs}/>`)
  }
  for (const h of f.holes ?? []) {
    // A hole poking past the silhouette (back vowel's inner circle) is
    // bounded by it — rim only the arc inside, like the unfilled rendering.
    const d = Math.hypot(h.cx - f.cx, h.cy - f.cy)
    const holeAttrs = attrsFor(h.tag ?? f.tag)
    if (d + h.r > f.r) {
      rims.push(arcInside(h, f, d, holeAttrs))
    } else {
      rims.push(`<circle cx="${h.cx}" cy="${h.cy}" r="${h.r}" fill="none" ${holeAttrs}/>`)
    }
  }
  return rims
}

/**
 * A line's window cut, restricted to the parts of the line that actually lie
 * over the fill `f`. Cutting the whole segment would bleed the band across a
 * hole's boundary wherever the line runs inside the hole near its rim (the
 * fill on the far side gets eaten with no line to justify it). Each in-fill
 * portion is extended past its ends so the window reaches through the
 * boundary rim instead of stopping short in a black wedge: generously where
 * the line leaves the fill circle entirely (no fill there, the overshoot is
 * invisible) and by one band width at hole boundaries (fill continues on the
 * far side, so the overshoot must stay small). Ends that stop inside the
 * fill are left exact.
 */
function lineCutsForFill(
  s: Extract<StrokeNode, { kind: 'line' }>,
  f: DiscNode,
  outerExt: number,
  holeExt: number,
): StrokeNode[] {
  const dx = s.x2 - s.x1
  const dy = s.y2 - s.y1
  const len = Math.hypot(dx, dy)
  if (len < 1e-6) return [s]
  const ux = dx / len
  const uy = dy / len
  const at = (t: number) => ({ x: s.x1 + ux * t, y: s.y1 + uy * t })
  const inHole = (t: number): boolean => {
    const p = at(t)
    return (f.holes ?? []).some((h) => Math.hypot(p.x - h.cx, p.y - h.cy) < h.r)
  }
  const filled = (t: number): boolean => {
    const p = at(t)
    const insideFill = Math.hypot(p.x - f.cx, p.y - f.cy) < f.r
    const insideClip = !f.clipTo || Math.hypot(p.x - f.clipTo.cx, p.y - f.clipTo.cy) < f.clipTo.r
    return insideFill && insideClip && !inHole(t)
  }

  const step = 1.5
  const cuts: StrokeNode[] = []
  const emit = (a: number, b: number): void => {
    // Probe just past each side: still filled → exact butt; inside a hole →
    // short extension through the rim; otherwise off the fill → generous.
    const extFor = (t: number): number => (filled(t) ? 0 : inHole(t) ? holeExt : outerExt)
    const pa = at(a - extFor(a - 2))
    const pb = at(b + extFor(b + 2))
    cuts.push({ ...s, x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y })
  }
  let runStart: number | null = null
  for (let t = 0; t <= len + step / 2; t += step) {
    const tt = Math.min(t, len)
    if (filled(tt)) {
      if (runStart === null) runStart = tt
    } else if (runStart !== null) {
      emit(runStart, tt - step)
      runStart = null
    }
  }
  if (runStart !== null) emit(runStart, len)
  return cuts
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
 *
 * `links` names split-diphthong circle pairs (SPEC §5.5): unlike ordinary
 * chained syllables, a diphthong's second circle keeps its FULL border, so the
 * two halves read as interlocking circles rather than one occluding the other.
 * The arc of the right circle that its left partner would otherwise cut off is
 * redrawn on top.
 */
export interface DiphthongLink {
  layer: number
  partner: number
}

export function renderLayers(
  layers: Scene[],
  discs: Circle[],
  opts: RenderOptions = {},
  links: DiphthongLink[] = [],
): string {
  const strokeWidth = opts.strokeWidth ?? 3
  const padding = opts.padding ?? 8
  const prefix = opts.idPrefix ?? 'g'

  // Visible paint only. Every `black`/`white` inside a <mask> below is mask
  // semantics (black hides, white shows) and must stay literal.
  const accentTags = new Set(opts.accentTags ?? [])
  const dim = opts.dim ?? 'black'
  const isAccented = (n: { tag?: NodeTag }): boolean =>
    opts.accent !== undefined && n.tag !== undefined && accentTags.has(n.tag)
  const paint = (n: { tag?: NodeTag }): string => (isAccented(n) ? opts.accent! : dim)
  const strokeAttrsFor = (color: string): string =>
    `stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round"`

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

  // Split-diphthong border completion (SPEC §5.5): redraw the arc of each right
  // circle that its left partner overlaps. Over a filled partner the arc is
  // subtracted from the fill (negative space that shows the background through),
  // keyed by the partner's layer; over an unfilled partner it's a black stroke
  // drawn on top.
  const diphCutsByLayer = new Map<number, string[]>()
  const diphOverlays: string[] = []
  for (const link of links) {
    const a = discs[link.layer]
    const partner = discs[link.partner]
    if (!a || !partner) continue
    const d = Math.hypot(a.cx - partner.cx, a.cy - partner.cy)
    if (d >= a.r + partner.r || d <= Math.abs(a.r - partner.r)) continue // no proper intersection
    const arc = arcInsideNode(a, partner, d)
    const partnerFilled = layers[link.partner]?.fills.some(
      (f) => f.cx === partner.cx && f.cy === partner.cy && f.r === partner.r,
    )
    if (partnerFilled) {
      const cut = strokeShape(arc, `stroke="black" stroke-width="${strokeWidth}"`)
      const list = diphCutsByLayer.get(link.partner) ?? []
      list.push(cut)
      diphCutsByLayer.set(link.partner, list)
    } else {
      diphOverlays.push(strokeShape(arc, strokeAttrsFor(paint({ tag: 'outer' }))))
    }
  }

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
    const rims: string[] = []
    const occluders = layers.slice(0, li + 1)
    layer.fills.forEach((f, fi) => {
      const cuts: string[] = []
      for (const hole of f.holes ?? []) {
        cuts.push(`<circle cx="${hole.cx}" cy="${hole.cy}" r="${hole.r}" fill="black"/>`)
      }
      for (const l of occluders) {
        for (const s of l.strokes) {
          const width = s.negative ? strokeWidth : bandWidth
          const shapes =
            s.kind === 'line' && !s.negative
              ? lineCutsForFill(s, f, bandWidth * 2, bandWidth)
              : [s]
          for (const shape of shapes) {
            cuts.push(strokeShape(shape, `stroke="black" stroke-width="${width}"`))
          }
        }
        for (const m of l.marks) {
          cuts.push(markShape(m, 'black', windowGap))
        }
      }
      // A diphthong's right-circle border, subtracted from this (filled) partner.
      for (const c of diphCutsByLayer.get(li) ?? []) cuts.push(c)
      const id = `${prefix}-fill-${li}-${fi}`
      const base = f.clipTo
        ? `<circle cx="${f.clipTo.cx}" cy="${f.clipTo.cy}" r="${f.clipTo.r}" fill="white"/>`
        : full
      defs.push(`<mask id="${id}">${base}${cuts.join('')}</mask>`)
      body.push(
        `<circle cx="${f.cx}" cy="${f.cy}" r="${f.r}" fill="${paint(f)}" mask="url(#${id})"/>`,
      )
      rims.push(...fillRims(f, (tag) => strokeAttrsFor(paint({ tag }))))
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
    const negatives = layer.strokes.filter((s) => s.negative)
    const positives = layer.strokes.filter((s) => !s.negative)
    const masked = Boolean(fillCuts) && negatives.length > 0
    if (masked) {
      defs.push(`<mask id="${prefix}-strokes-${li}">${full}${fillCuts}</mask>`)
      body.push(`<g mask="url(#${prefix}-strokes-${li})">`)
    } else {
      body.push('<g>')
    }
    for (const s of negatives) body.push(strokeShape(s, strokeAttrsFor(paint(s))))
    body.push('</g>')
    // An accented negative stroke would otherwise be invisible over a fill: it
    // is masked away there and only reads as the exact-width cut in the fill,
    // i.e. as background. Redraw it unmasked so the accent actually lands —
    // a brass inner ring on a close vowel's black disc rather than a white one.
    if (masked) {
      for (const s of negatives) {
        if (isAccented(s)) body.push(strokeShape(s, strokeAttrsFor(opts.accent!)))
      }
    }
    for (const s of positives) body.push(strokeShape(s, strokeAttrsFor(paint(s))))

    for (const m of layer.marks) body.push(markShape(m, paint(m)))
    // Fill boundary rims go last so nothing in the layer interrupts them.
    body.push(...rims)
    body.push('</g>')
  })

  // Diphthong border arcs over unfilled partners are drawn on top; the filled
  // case was already subtracted from the partner's fill above.
  body.push(...diphOverlays)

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
