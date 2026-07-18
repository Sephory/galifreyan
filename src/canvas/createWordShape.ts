import { Editor, createShapeId } from 'tldraw'
import type { GallifreyanShape } from './GallifreyanShapeUtil'

export function createWordShape(
  editor: Editor,
  props: { ipa: string; english?: string },
) {
  const id = createShapeId()
  const w = 240
  const h = 120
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
      seed: 0,
      startIndicator: true,
    },
  })
  editor.select(id)
  return id
}
