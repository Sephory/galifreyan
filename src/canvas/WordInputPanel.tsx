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
      startIndicator: input.startIndicator,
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
    <div className="panel panel--floating">
      <div className="panel__head">
        <div className="segmented" role="radiogroup" aria-label="Input mode">
          <label>
            <input
              type="radio"
              checked={input.mode === 'english'}
              onChange={() => input.setMode('english')}
            />
            English
          </label>
          <label>
            <input
              type="radio"
              checked={input.mode === 'ipa'}
              onChange={() => input.setMode('ipa')}
            />
            IPA
          </label>
        </div>
        <label className="checkbox" title="Mark the 12 o'clock reading origin on the first circle">
          <input
            type="checkbox"
            checked={input.startIndicator}
            onChange={(e) => input.setStartIndicator(e.target.checked)}
          />
          Origin
        </label>
        <button
          className="btn btn--push"
          onClick={reroll}
          title="Redraw with a different layout (applies to selected words, or the preview)"
        >
          ↻ Re-roll
        </button>
      </div>

      {input.mode === 'english' && (
        <div className="row">
          <input
            className="field"
            value={input.english}
            onChange={(e) => input.setEnglish(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && input.transcribe()}
            placeholder="English word, e.g. companion"
          />
          <button className="btn btn--primary" onClick={input.transcribe} disabled={input.busy}>
            {input.busy ? '…' : 'Transcribe'}
          </button>
        </div>
      )}

      <div className="row">
        <input
          className="field field--mono"
          value={input.ipa}
          onChange={(e) => input.setIpa(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addToCanvas()}
          placeholder="IPA with syllable dots, e.g. kəm.pæn.jən"
        />
        <button className="btn btn--primary" onClick={addToCanvas} disabled={!input.ready}>
          Add to canvas
        </button>
      </div>

      {input.previewError && <p className="note note--error">{input.previewError}</p>}
      {input.status && <p className="note note--warn">{input.status}</p>}
      {previewSvg && (
        <div className="stage">
          <div
            className="stage__svg"
            dangerouslySetInnerHTML={{
              __html: previewSvg.replace(
                '<svg ',
                '<svg height="96" preserveAspectRatio="xMidYMid meet" ',
              ),
            }}
          />
        </div>
      )}
    </div>
  )
}
