import { useEffect, useMemo, useState } from 'react'
import { isWordSvgError, renderWordSvg } from '../canvas/wordSvg'
import { arpabetToIpa } from '../gallifreyan/english/arpabetToIpa'
import { lookupArpabet } from '../gallifreyan/english/cmudict'
import { randomWord } from './words'

interface Puzzle {
  word: string
  ipa: string
}

type GuessResult =
  | { kind: 'correct'; guess: string }
  | { kind: 'homophone'; guess: string }
  | { kind: 'wrong'; guess: string }

async function makePuzzle(exclude?: string): Promise<Puzzle> {
  // Words in the list should all be in the dictionary; skip any that aren't.
  for (;;) {
    const word = randomWord(exclude)
    const arpabet = await lookupArpabet(word)
    if (arpabet) return { word, ipa: arpabetToIpa(arpabet) }
  }
}

/** Guessing game — a random word is drawn and the player names it. */
export function GuessPage() {
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null)
  const [seed, setSeed] = useState(0)
  const [guess, setGuess] = useState('')
  const [result, setResult] = useState<GuessResult | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [checking, setChecking] = useState(false)

  const newWord = (exclude?: string) => {
    setPuzzle(null)
    setSeed(0)
    setGuess('')
    setResult(null)
    setRevealed(false)
    makePuzzle(exclude).then(setPuzzle)
  }

  useEffect(() => {
    newWord()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const rendered = useMemo(
    () => (puzzle ? renderWordSvg(puzzle.ipa, seed, false, 'guess') : null),
    [puzzle, seed],
  )
  const svg = rendered && !isWordSvgError(rendered) ? rendered.svg : null

  const solved = revealed || result?.kind === 'correct' || result?.kind === 'homophone'

  const submitGuess = async () => {
    if (!puzzle || solved || checking) return
    const attempt = guess.trim().toLowerCase()
    if (!attempt) return
    if (attempt === puzzle.word) {
      setResult({ kind: 'correct', guess: attempt })
      return
    }
    // The glyph encodes pronunciation, so a homophone is also a fair answer.
    setChecking(true)
    try {
      const arpabet = await lookupArpabet(attempt)
      if (arpabet && arpabetToIpa(arpabet) === puzzle.ipa) {
        setResult({ kind: 'homophone', guess: attempt })
      } else {
        setResult({ kind: 'wrong', guess: attempt })
      }
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="page">
      <div className="page__inner">
        <header className="masthead">
          <div>
            <p className="eyebrow">Read the script</p>
            <h1 className="wordmark">
              <span className="wordmark__mark" aria-hidden="true" />
              Guess the word
            </h1>
          </div>
          <a className="navlink" href="/?generator">
            ← Generator
          </a>
        </header>

        <p className="lede">
          This glyph spells one English word. What is it? A homophone counts too.
        </p>

        <div className="stage">
          {svg ? (
            <div
              className="stage__svg"
              dangerouslySetInnerHTML={{ __html: svg.replace('<svg ', '<svg width="100%" ') }}
            />
          ) : (
            <p className="stage__placeholder">
              {rendered && isWordSvgError(rendered) ? rendered.error : 'Drawing…'}
            </p>
          )}
        </div>

        <div className="panel">
          <div className="row">
            <input
              className="field"
              value={guess}
              onChange={(e) => {
                setGuess(e.target.value)
                if (result?.kind === 'wrong') setResult(null)
              }}
              onKeyDown={(e) => e.key === 'Enter' && submitGuess()}
              placeholder="Your guess"
              disabled={!puzzle || solved}
              autoFocus
            />
            <button
              className="btn btn--primary"
              onClick={submitGuess}
              disabled={!puzzle || solved || checking || !guess.trim()}
            >
              {checking ? '…' : 'Submit guess'}
            </button>
          </div>

          <div className="actions">
            <button
              className="btn"
              onClick={() => setSeed((s) => s + 1)}
              disabled={!svg}
              title="Redraw the same word with a different layout"
            >
              ↻ Re-roll drawing
            </button>
            <button className="btn" onClick={() => setRevealed(true)} disabled={!puzzle || solved}>
              Reveal answer
            </button>
            <button className="btn btn--push" onClick={() => newWord(puzzle?.word)}>
              New word
            </button>
          </div>

          {result?.kind === 'correct' && (
            <p className="note note--ok">
              Correct — it&apos;s <strong>{puzzle?.word}</strong>.
            </p>
          )}
          {result?.kind === 'homophone' && (
            <p className="note note--ok">
              Close enough — &ldquo;{result.guess}&rdquo; sounds the same. The word was{' '}
              <strong>{puzzle?.word}</strong>.
            </p>
          )}
          {result?.kind === 'wrong' && (
            <p className="note note--error">Not &ldquo;{result.guess}&rdquo; — try again.</p>
          )}
          {revealed && result?.kind !== 'correct' && result?.kind !== 'homophone' && (
            <p className="note">
              The word was <strong>{puzzle?.word}</strong> (<code>{puzzle?.ipa}</code>).
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
