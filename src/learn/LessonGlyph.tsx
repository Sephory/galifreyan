import { useMemo } from 'react'
import { isWordSvgError, renderWordSvg } from '../gallifreyan/render/wordSvg'
import type { RenderOptions } from '../gallifreyan/render/toSvgString'
import type { Accent } from './lessonTypes'

/**
 * Literal colours rather than `var(--mark)`: the renderer's output is a
 * standalone SVG string, so it should not depend on the page's custom
 * properties resolving. These match --mark and a slightly deeper --line.
 */
const ACCENT_COLOR = '#c58a2e'
const DIM_COLOR = '#b5b1a2'

function optionsFor(accent?: Accent): Omit<RenderOptions, 'idPrefix'> | undefined {
  if (!accent) return undefined
  return {
    accent: ACCENT_COLOR,
    accentTags: accent.tags,
    ...(accent.dim ? { dim: DIM_COLOR } : {}),
  }
}

export interface LessonGlyphProps {
  ipa: string
  accent?: Accent
  startIndicator?: boolean
  seed?: number
  /** must be unique per glyph on the page, or SVG mask ids collide */
  idPrefix: string
  className?: string
}

export function LessonGlyph({
  ipa,
  accent,
  startIndicator,
  seed,
  idPrefix,
  className = 'stage__svg',
}: LessonGlyphProps) {
  const rendered = useMemo(
    () => renderWordSvg(ipa, seed ?? 0, startIndicator ?? false, idPrefix, optionsFor(accent)),
    [ipa, seed, startIndicator, idPrefix, accent],
  )

  if (isWordSvgError(rendered)) {
    return <p className="stage__placeholder">{rendered.error}</p>
  }
  return (
    <div
      className={className}
      dangerouslySetInnerHTML={{
        __html: rendered.svg.replace('<svg ', '<svg width="100%" '),
      }}
    />
  )
}
