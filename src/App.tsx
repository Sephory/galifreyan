import { Tldraw } from 'tldraw'
import { GallifreyanShapeUtil } from './canvas/GallifreyanShapeUtil'
import { WordInputPanel } from './canvas/WordInputPanel'
import { GalleryPage } from './dev/GalleryPage'

const shapeUtils = [GallifreyanShapeUtil]
const components = { TopPanel: WordInputPanel }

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
      />
    </div>
  )
}
