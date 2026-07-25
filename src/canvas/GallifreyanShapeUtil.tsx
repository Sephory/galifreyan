import {
  BaseBoxShapeUtil,
  RecordProps,
  SVGContainer,
  T,
  TLBaseShape,
} from 'tldraw'
import { isWordSvgError, renderWordSvg } from './wordSvg'

export interface GallifreyanWordProps {
  w: number
  h: number
  ipa: string
  english: string
  seed: number
  startIndicator: boolean
}

declare module '@tldraw/tlschema' {
  interface TLGlobalShapePropsMap {
    'gallifreyan-word': GallifreyanWordProps
  }
}

export type GallifreyanShape = TLBaseShape<'gallifreyan-word', GallifreyanWordProps>

function maskPrefix(shapeId: string): string {
  return `gw-${shapeId.replace(/[^a-zA-Z0-9_-]/g, '')}`
}

function WordGlyphContent({ shape }: { shape: GallifreyanShape }) {
  const { w, h, ipa, seed, startIndicator } = shape.props
  const result = renderWordSvg(ipa, seed, startIndicator, maskPrefix(shape.id))
  if (isWordSvgError(result)) {
    return (
      <g>
        <rect width={w} height={h} fill="#fee" stroke="#c00" rx={8} />
        <text x={w / 2} y={h / 2} textAnchor="middle" fontSize={12} fill="#c00">
          {result.error}
        </text>
      </g>
    )
  }
  const { viewBox, inner } = result
  const scale = Math.min(w / viewBox.width, h / viewBox.height)
  const tx = -viewBox.minX * scale + (w - viewBox.width * scale) / 2
  const ty = -viewBox.minY * scale + (h - viewBox.height * scale) / 2
  return (
    <g
      transform={`translate(${tx} ${ty}) scale(${scale})`}
      dangerouslySetInnerHTML={{ __html: inner }}
    />
  )
}

export class GallifreyanShapeUtil extends BaseBoxShapeUtil<GallifreyanShape> {
  static override type = 'gallifreyan-word' as const
  static override props: RecordProps<GallifreyanShape> = {
    w: T.number,
    h: T.number,
    ipa: T.string,
    english: T.string,
    seed: T.number,
    startIndicator: T.boolean,
  }

  override getDefaultProps(): GallifreyanShape['props'] {
    return {
      w: 240,
      h: 120,
      ipa: '',
      english: '',
      seed: 0,
      startIndicator: false,
    }
  }

  override isAspectRatioLocked() {
    return true
  }

  override component(shape: GallifreyanShape) {
    return (
      <SVGContainer>
        <WordGlyphContent shape={shape} />
      </SVGContainer>
    )
  }

  override toSvg(shape: GallifreyanShape) {
    return <WordGlyphContent shape={shape} />
  }

  override getIndicatorPath(shape: GallifreyanShape) {
    const { w, h } = shape.props
    const path = new Path2D()
    path.rect(0, 0, w, h)
    return path
  }
}
