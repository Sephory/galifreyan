import { Tldraw } from 'tldraw'
import { GallifreyanShapeUtil } from './canvas/GallifreyanShapeUtil'
import { WordInputPanel } from './canvas/WordInputPanel'

const shapeUtils = [GallifreyanShapeUtil]
const components = { TopPanel: WordInputPanel }

export function App() {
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
