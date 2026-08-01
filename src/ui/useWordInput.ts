import { useMemo, useState } from 'react'
import { arpabetToIpa } from '../gallifreyan/english/arpabetToIpa'
import { lookupArpabet } from '../gallifreyan/english/cmudict'
import { WordSvg, WordSvgError, isWordSvgError, renderWordSvg } from '../gallifreyan/render/wordSvg'

export type InputMode = 'english' | 'ipa'

export interface WordInput {
  mode: InputMode
  setMode: (m: InputMode) => void
  english: string
  setEnglish: (v: string) => void
  ipa: string
  /** setting the IPA resets the seed to the word's canonical layout */
  setIpa: (v: string) => void
  seed: number
  startIndicator: boolean
  setStartIndicator: (v: boolean) => void
  rerollPreview: () => void
  transcribe: () => Promise<void>
  busy: boolean
  status: string | null
  setStatus: (s: string | null) => void
  preview: WordSvg | WordSvgError | null
  previewError: string | null
  /** valid, renderable word ready to use */
  ready: boolean
}

export function useWordInput(idPrefix: string): WordInput {
  const [mode, setMode] = useState<InputMode>('english')
  const [english, setEnglish] = useState('')
  const [ipa, setIpaRaw] = useState('')
  const [seed, setSeed] = useState(0)
  const [startIndicator, setStartIndicator] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const preview = useMemo(() => {
    const trimmed = ipa.trim()
    if (!trimmed) return null
    return renderWordSvg(trimmed, seed, startIndicator, idPrefix)
  }, [ipa, seed, startIndicator, idPrefix])

  const setIpa = (v: string) => {
    setIpaRaw(v)
    setSeed(0)
  }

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

  return {
    mode,
    setMode,
    english,
    setEnglish,
    ipa,
    setIpa,
    seed,
    startIndicator,
    setStartIndicator,
    rerollPreview: () => setSeed((s) => s + 1),
    transcribe,
    busy,
    status,
    setStatus,
    preview,
    previewError: preview && isWordSvgError(preview) ? preview.error : null,
    ready: !!preview && !isWordSvgError(preview),
  }
}
