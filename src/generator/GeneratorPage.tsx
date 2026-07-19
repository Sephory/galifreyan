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
    <div
      style={{
        minHeight: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        fontFamily: 'sans-serif',
        padding: 24,
        gap: 16,
        boxSizing: 'border-box',
      }}
    >
      <header style={{ display: 'flex', gap: 16, alignItems: 'baseline' }}>
        <h1 style={{ margin: 0, fontSize: 22 }}>Gallifreyan generator</h1>
        <a href="/">canvas</a>
        <a href="/?gallery">gallery</a>
      </header>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          width: 420,
          maxWidth: '100%',
        }}
      >
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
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
            onClick={input.rerollPreview}
            disabled={!input.ready}
            title="Redraw with a different layout"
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
              style={{ flex: 1, fontSize: 15, padding: 6 }}
              autoFocus
            />
            <button onClick={input.transcribe} disabled={input.busy}>
              {input.busy ? '…' : 'Transcribe'}
            </button>
          </div>
        )}

        <input
          value={input.ipa}
          onChange={(e) => input.setIpa(e.target.value)}
          placeholder="IPA with syllable dots, e.g. kəm.pæn.jən"
          style={{ fontSize: 15, padding: 6 }}
          autoFocus={input.mode === 'ipa'}
        />

        {input.previewError && <div style={{ color: '#c00' }}>{input.previewError}</div>}
        {input.status && <div style={{ color: '#c60' }}>{input.status}</div>}
      </div>

      {svg && (
        <>
          <div
            style={{ width: 'min(90vw, 900px)' }}
            dangerouslySetInnerHTML={{
              __html: svg.replace('<svg ', '<svg width="100%" '),
            }}
          />
          <button onClick={() => downloadSvg(svg, input.english.trim() || input.ipa.trim())}>
            Download SVG
          </button>
        </>
      )}
    </div>
  )
}
