import {
  BaseBoxShapeUtil,
  RecordProps,
  SVGContainer,
  T,
  TLBaseShape,
} from 'tldraw'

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
      startIndicator: true,
    }
  }

  override isAspectRatioLocked() {
    return true
  }

  override component(shape: GallifreyanShape) {
    const { w, h, ipa } = shape.props
    const r = Math.min(w, h) / 2 - 4
    return (
      <SVGContainer>
        {/* Placeholder rendering until the layout engine lands (Milestones 2-5) */}
        <circle
          cx={w / 2}
          cy={h / 2}
          r={Math.max(r, 4)}
          fill="none"
          stroke="black"
          strokeWidth={3}
        />
        <text
          x={w / 2}
          y={h / 2}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={14}
          fontFamily="sans-serif"
        >
          {ipa || '…'}
        </text>
      </SVGContainer>
    )
  }

  override getIndicatorPath(shape: GallifreyanShape) {
    const { w, h } = shape.props
    const path = new Path2D()
    path.rect(0, 0, w, h)
    return path
  }
}
