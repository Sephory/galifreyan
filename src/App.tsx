import { Editor, Tldraw } from 'tldraw'
import { GallifreyanShapeUtil } from './canvas/GallifreyanShapeUtil'
import { WordInputPanel } from './canvas/WordInputPanel'
import { createWordShape } from './canvas/createWordShape'
import { GalleryPage } from './dev/GalleryPage'

const shapeUtils = [GallifreyanShapeUtil]
const components = { TopPanel: WordInputPanel }

function onMount(editor: Editor) {
  // ?demo=kəm.pæn.jən drops the word onto an empty canvas (useful for sharing
  // and for headless smoke tests).
  const demo = new URLSearchParams(window.location.search).get('demo')
  if (demo && editor.getCurrentPageShapes().length === 0) {
    createWordShape(editor, { ipa: demo })
  }
}

export function App() {
  if (new URLSearchParams(window.location.search).has('gallery')) {
    return <GalleryPage />
  }
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Tldraw
        persistenceKey="galifreyan"
        shapeUtils={shapeUtils}
        components={components}
        onMount={onMount}
      />
    </div>
  )
}
