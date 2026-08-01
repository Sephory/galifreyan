import { useEffect } from 'react'
import { isWordSvgError } from '../canvas/wordSvg'
import { useWordInput } from '../ui/useWordInput'

function downloadSvg(svg: string, name: string) {
  const blob = new Blob([svg], { type: 'image/svg+xml' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${name || 'word'}.svg`
  a.click()
  URL.revokeObjectURL(url)
}

/** Standalone word generator — no canvas, just input and the rendered glyph. */
export function GeneratorPage() {
  const input = useWordInput('generator')
  const svg = input.preview && !isWordSvgError(input.preview) ? input.preview.svg : null

  // Support linkable words: /?generator&ipa=kəm.pæn.jən
  const { setIpa, setMode } = input
  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('ipa')
    if (param) {
      setMode('ipa')
      setIpa(param)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="page">
      <div className="page__inner">
        <header className="masthead">
          <div>
            <p className="eyebrow">IPA · circular script</p>
            <h1 className="wordmark">
              <span className="wordmark__mark" aria-hidden="true" />
              Gallifreyan
            </h1>
          </div>
          <span className="navgroup">
            <a className="navlink" href="/?learn">
              Learn →
            </a>
            <a className="navlink" href="/?guess">
              Guessing game →
            </a>
          </span>
        </header>

        <p className="lede">
          Type a word or its IPA and it&apos;s drawn as a syllable-chained glyph — one
          circle per syllable.
        </p>

        <div className="panel">
          <div className="panel__head">
            <p className="eyebrow" style={{ margin: 0 }}>
              Sound
            </p>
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
          </div>

          {input.mode === 'english' && (
            <div className="row">
              <input
                className="field"
                value={input.english}
                onChange={(e) => input.setEnglish(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && input.transcribe()}
                placeholder="English word, e.g. companion"
                autoFocus
              />
              <button className="btn btn--primary" onClick={input.transcribe} disabled={input.busy}>
                {input.busy ? '…' : 'Transcribe'}
              </button>
            </div>
          )}

          <input
            className="field field--mono"
            value={input.ipa}
            onChange={(e) => input.setIpa(e.target.value)}
            placeholder="IPA with syllable dots, e.g. kəm.pæn.jən"
            autoFocus={input.mode === 'ipa'}
          />

          {input.previewError && <p className="note note--error">{input.previewError}</p>}
          {input.status && <p className="note note--warn">{input.status}</p>}
        </div>

        <div className="stage">
          {svg ? (
            <div
              className="stage__svg"
              dangerouslySetInnerHTML={{
                __html: svg.replace('<svg ', '<svg width="100%" '),
              }}
            />
          ) : (
            <p className="stage__placeholder">Your glyph appears here.</p>
          )}
        </div>

        {svg && (
          <div className="actions">
            <button
              className="btn"
              onClick={input.rerollPreview}
              disabled={!input.ready}
              title="Redraw the same word with a different layout"
            >
              ↻ Re-roll layout
            </button>
            <button
              className="btn btn--primary btn--push"
              onClick={() => downloadSvg(svg, input.english.trim() || input.ipa.trim())}
            >
              Download SVG
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
