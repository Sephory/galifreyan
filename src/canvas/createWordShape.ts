import { Editor, createShapeId } from 'tldraw'
import type { GallifreyanShape } from './GallifreyanShapeUtil'
import { isWordSvgError, renderWordSvg } from './wordSvg'

const DEFAULT_HEIGHT = 140

export function createWordShape(
  editor: Editor,
  props: { ipa: string; english?: string; seed?: number; startIndicator?: boolean },
) {
  const id = createShapeId()
  const seed = props.seed ?? 0
  const startIndicator = props.startIndicator ?? false
  // Size the shape to the word's natural aspect ratio.
  const probe = renderWordSvg(props.ipa, seed, startIndicator, 'probe')
  const aspect = isWordSvgError(probe)
    ? 2
    : probe.viewBox.width / probe.viewBox.height
  const h = DEFAULT_HEIGHT
  const w = Math.round(h * aspect)
  const center = editor.getViewportPageBounds().center
  editor.createShape<GallifreyanShape>({
    id,
    type: 'gallifreyan-word',
    x: center.x - w / 2,
    y: center.y - h / 2,
    props: {
      w,
      h,
      ipa: props.ipa,
      english: props.english ?? '',
      seed,
      startIndicator,
    },
  })
  editor.select(id)
  return id
}
