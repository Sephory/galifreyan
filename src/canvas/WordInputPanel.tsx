import { useMemo, useState } from 'react'
import { useEditor } from 'tldraw'
import { arpabetToIpa } from '../gallifreyan/english/arpabetToIpa'
import { lookupArpabet } from '../gallifreyan/english/cmudict'
import { createWordShape } from './createWordShape'
import { isWordSvgError, renderWordSvg } from './wordSvg'

type Mode = 'english' | 'ipa'

export function WordInputPanel() {
  const editor = useEditor()
  const [mode, setMode] = useState<Mode>('english')
  const [english, setEnglish] = useState('')
  const [ipa, setIpa] = useState('')
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const preview = useMemo(() => {
    const trimmed = ipa.trim()
    if (!trimmed) return null
    return renderWordSvg(trimmed, 0, true, 'preview')
  }, [ipa])

  const transcribe = async () => {
    const word = english.trim()
    if (!word) return
    setBusy(true)
    setStatus(null)
    try {
      const arpabet = await lookupArpabet(word)
      if (!arpabet) {
        setStatus(`"${word}" is not in the dictionary — enter IPA manually`)
        return
      }
      setIpa(arpabetToIpa(arpabet))
    } finally {
      setBusy(false)
    }
  }

  const addToCanvas = () => {
    const trimmed = ipa.trim()
    if (!trimmed || !preview || isWordSvgError(preview)) return
    createWordShape(editor, { ipa: trimmed, english: english.trim() })
    setStatus(null)
  }

  const previewError = preview && isWordSvgError(preview) ? preview.error : null
  const canAdd = !!preview && !isWordSvgError(preview)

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
            checked={mode === 'english'}
            onChange={() => setMode('english')}
          />{' '}
          English
        </label>
        <label>
          <input
            type="radio"
            checked={mode === 'ipa'}
            onChange={() => setMode('ipa')}
          />{' '}
          IPA
        </label>
      </div>

      {mode === 'english' && (
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            value={english}
            onChange={(e) => setEnglish(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && transcribe()}
            placeholder="English word, e.g. companion"
            style={{ flex: 1 }}
          />
          <button onClick={transcribe} disabled={busy}>
            {busy ? '…' : 'Transcribe'}
          </button>
        </div>
      )}

      <div style={{ display: 'flex', gap: 6 }}>
        <input
          value={ipa}
          onChange={(e) => setIpa(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addToCanvas()}
          placeholder="IPA with syllable dots, e.g. kəm.pæn.jən"
          style={{ flex: 1 }}
        />
        <button onClick={addToCanvas} disabled={!canAdd}>
          Add to canvas
        </button>
      </div>

      {previewError && <div style={{ color: '#c00' }}>{previewError}</div>}
      {status && <div style={{ color: '#c60' }}>{status}</div>}
      {canAdd && (
        <div
          style={{ height: 72, display: 'flex', justifyContent: 'center' }}
          dangerouslySetInnerHTML={{
            __html: preview.svg.replace(
              '<svg ',
              '<svg height="72" preserveAspectRatio="xMidYMid meet" ',
            ),
          }}
        />
      )}
    </div>
  )
}
