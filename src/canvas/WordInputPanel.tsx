import { useState } from 'react'
import { useEditor } from 'tldraw'
import { createWordShape } from './createWordShape'

export function WordInputPanel() {
  const editor = useEditor()
  const [ipa, setIpa] = useState('')

  const submit = () => {
    const trimmed = ipa.trim()
    if (!trimmed) return
    createWordShape(editor, { ipa: trimmed })
    setIpa('')
  }

  return (
    <div
      style={{
        display: 'flex',
        gap: 8,
        padding: 8,
        pointerEvents: 'all',
        background: 'white',
        borderRadius: 8,
        boxShadow: '0 1px 4px rgba(0,0,0,0.2)',
        margin: 8,
      }}
    >
      <input
        value={ipa}
        onChange={(e) => setIpa(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder="IPA, e.g. kəm.pæn.jən"
        style={{ width: 220 }}
      />
      <button onClick={submit}>Add word</button>
    </div>
  )
}
