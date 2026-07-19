import { useEditor } from 'tldraw'
import { useWordInput } from '../ui/useWordInput'
import type { GallifreyanShape } from './GallifreyanShapeUtil'
import { createWordShape } from './createWordShape'
import { isWordSvgError } from './wordSvg'

export function WordInputPanel() {
  const editor = useEditor()
  const input = useWordInput('preview')

  const addToCanvas = () => {
    const trimmed = input.ipa.trim()
    if (!trimmed || !input.ready) return
    createWordShape(editor, {
      ipa: trimmed,
      english: input.english.trim(),
      seed: input.seed,
    })
    input.setStatus(null)
  }

  /** Re-render the selected words (or the preview) with a fresh seed. */
  const reroll = () => {
    const selected = editor
      .getSelectedShapes()
      .filter((s): s is GallifreyanShape => s.type === 'gallifreyan-word')
    if (selected.length > 0) {
      editor.updateShapes(
        selected.map((s) => ({
          id: s.id,
          type: s.type,
          props: { seed: s.props.seed + 1 },
        })),
      )
      return
    }
    if (input.ready) input.rerollPreview()
  }

  const previewSvg =
    input.preview && !isWordSvgError(input.preview) ? input.preview.svg : null

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        padding: 10,
        pointerEvents: 'all',
        background: 'white',
        borderRadius: 10,
        boxShadow: '0 1px 4px rgba(0,0,0,0.2)',
        margin: 8,
        minWidth: 340,
        fontSize: 13,
      }}
    >
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <label>
          <input
            type="radio"
            checked={input.mode === 'english'}
            onChange={() => input.setMode('english')}
          />{' '}
          English
        </label>
        <label>
          <input
            type="radio"
            checked={input.mode === 'ipa'}
            onChange={() => input.setMode('ipa')}
          />{' '}
          IPA
        </label>
        <button
          onClick={reroll}
          title="Redraw with a different layout (applies to selected words, or the preview)"
          style={{ marginLeft: 'auto' }}
        >
          ↻ Re-roll
        </button>
      </div>

      {input.mode === 'english' && (
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            value={input.english}
            onChange={(e) => input.setEnglish(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && input.transcribe()}
            placeholder="English word, e.g. companion"
            style={{ flex: 1 }}
          />
          <button onClick={input.transcribe} disabled={input.busy}>
            {input.busy ? '…' : 'Transcribe'}
          </button>
        </div>
      )}

      <div style={{ display: 'flex', gap: 6 }}>
        <input
          value={input.ipa}
          onChange={(e) => input.setIpa(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addToCanvas()}
          placeholder="IPA with syllable dots, e.g. kəm.pæn.jən"
          style={{ flex: 1 }}
        />
        <button onClick={addToCanvas} disabled={!input.ready}>
          Add to canvas
        </button>
      </div>

      {input.previewError && <div style={{ color: '#c00' }}>{input.previewError}</div>}
      {input.status && <div style={{ color: '#c60' }}>{input.status}</div>}
      {previewSvg && (
        <div
          style={{ height: 72, display: 'flex', justifyContent: 'center' }}
          dangerouslySetInnerHTML={{
            __html: previewSvg.replace(
              '<svg ',
              '<svg height="72" preserveAspectRatio="xMidYMid meet" ',
            ),
          }}
        />
      )}
    </div>
  )
}
