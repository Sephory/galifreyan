import { Editor, Tldraw } from 'tldraw'
import { GallifreyanShapeUtil } from './canvas/GallifreyanShapeUtil'
import { WordInputPanel } from './canvas/WordInputPanel'
import { createWordShape } from './canvas/createWordShape'
import { GalleryPage } from './dev/GalleryPage'
import { GeneratorPage } from './generator/GeneratorPage'
import { GuessPage } from './guess/GuessPage'
import { LearnPage } from './learn/LearnPage'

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
  const params = new URLSearchParams(window.location.search)
  if (params.has('learn')) {
    return <LearnPage />
  }
  if (params.has('guess')) {
    return <GuessPage />
  }
  // The canvas and gallery views are hidden from the UI but still reachable by
  // URL for development.
  if (params.has('gallery')) {
    return <GalleryPage />
  }
  if (params.has('canvas')) {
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
  // The generator is the default view.
  return <GeneratorPage />
}
