import { useEffect, useMemo, useState } from 'react'
import { hashString, makeRng } from '../gallifreyan/layout/rng'
import { LessonGlyph } from './LessonGlyph'
import { checkGuess, type GuessVerdict } from '../ui/checkGuess'
import type { ChoiceItem, Lesson } from './lessonTypes'
import { filterPool, loadWordPool, randomFromPool, type PoolWord } from './wordPool'

export function LessonQuiz({ lesson }: { lesson: Lesson }) {
  if (lesson.quiz.kind === 'none') return null
  return (
    <section className="quiz">
      <h2 className="quiz__head">Check yourself</h2>
      {lesson.quiz.kind === 'choice' ? (
        <ChoiceQuiz lesson={lesson} make={lesson.quiz.make} />
      ) : (
        <WordQuiz lesson={lesson} />
      )}
    </section>
  )
}

/* ---- Multiple choice --------------------------------------------------- */

function ChoiceQuiz({ lesson, make }: { lesson: Lesson; make: (rng: ReturnType<typeof makeRng>) => ChoiceItem }) {
  const count = lesson.quizCount ?? 4
  const [round, setRound] = useState(() => Math.floor(Math.random() * 1e9))
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [score, setScore] = useState(0)

  // One rng drives the whole round, so a round is reproducible from its seed.
  const items = useMemo(() => {
    const rng = makeRng(hashString(`${lesson.id}:${round}`))
    return Array.from({ length: count }, () => make(rng))
  }, [lesson.id, round, count, make])

  const restart = () => {
    setRound(Math.floor(Math.random() * 1e9))
    setIndex(0)
    setPicked(null)
    setScore(0)
  }

  // A fresh lesson means a fresh round.
  useEffect(restart, [lesson.id])

  const item = items[index]
  if (!item) return null

  const done = index >= count - 1 && picked !== null
  const answered = picked !== null
  const correct = picked === item.answer

  const choose = (i: number) => {
    if (answered) return
    setPicked(i)
    if (i === item.answer) setScore((s) => s + 1)
  }

  return (
    <div className="panel">
      <div className="quiz__bar">
        <span className="quiz__count">
          {index + 1} / {count}
        </span>
        <span className="quiz__score">{score} correct</span>
      </div>

      <p className="quiz__prompt">{item.prompt}</p>

      <div className="stage stage--quiz">
        <LessonGlyph
          ipa={item.ipa}
          accent={item.accent}
          seed={item.seed}
          idPrefix={`quiz-${lesson.id}-${round}-${index}`}
        />
      </div>

      <div className="choices">
        {item.options.map((option, i) => (
          <button
            key={option}
            className={[
              'choice',
              answered && i === item.answer ? 'choice--right' : '',
              answered && i === picked && i !== item.answer ? 'choice--wrong' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() => choose(i)}
            disabled={answered}
          >
            {option}
          </button>
        ))}
      </div>

      {answered && (
        <p className={correct ? 'note note--ok' : 'note note--error'}>
          {correct ? 'Correct.' : 'Not quite.'} {item.explain}
        </p>
      )}

      <div className="actions">
        {answered && !done && (
          <button
            className="btn btn--primary"
            onClick={() => {
              setIndex((i) => i + 1)
              setPicked(null)
            }}
          >
            Next question
          </button>
        )}
        {done && (
          <>
            <p className="note">
              <strong>
                {score} / {count}
              </strong>{' '}
              this round.
            </p>
            <button className="btn btn--push" onClick={restart}>
              ↻ New round
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/* ---- Type the word ----------------------------------------------------- */

function WordQuiz({ lesson }: { lesson: Lesson }) {
  const [pool, setPool] = useState<PoolWord[] | null>(null)
  const [target, setTarget] = useState<PoolWord | null>(null)
  const [drawing, setDrawing] = useState(0)
  const [guess, setGuess] = useState('')
  const [verdict, setVerdict] = useState<GuessVerdict | null>(null)
  const [attempted, setAttempted] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    let cancelled = false
    setPool(null)
    setTarget(null)
    loadWordPool().then((all) => {
      if (cancelled) return
      const usable = filterPool(all, lesson.inventory)
      setPool(usable)
      setTarget(randomFromPool(usable, Math.random))
    })
    return () => {
      cancelled = true
    }
  }, [lesson.id, lesson.inventory])

  const nextWord = () => {
    if (!pool) return
    setTarget(randomFromPool(pool, Math.random, target?.word))
    setDrawing(0)
    setGuess('')
    setVerdict(null)
    setAttempted('')
    setRevealed(false)
  }

  const solved = revealed || verdict === 'correct' || verdict === 'homophone'

  const submit = async () => {
    if (!target || solved || checking) return
    const attempt = guess.trim().toLowerCase()
    if (!attempt) return
    setAttempted(attempt)
    setChecking(true)
    try {
      setVerdict(await checkGuess(attempt, target))
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="panel">
      <p className="quiz__prompt">
        This glyph spells one English word, using only what you have met so far. What is it?
      </p>

      <div className="stage stage--quiz">
        {target ? (
          <LessonGlyph
            ipa={target.ipa}
            seed={drawing}
            idPrefix={`word-${lesson.id}-${target.word}`}
          />
        ) : (
          <p className="stage__placeholder">
            {pool && pool.length === 0 ? 'No words in scope' : 'Drawing…'}
          </p>
        )}
      </div>

      <div className="row">
        <input
          className="field"
          value={guess}
          onChange={(e) => {
            setGuess(e.target.value)
            if (verdict === 'wrong') setVerdict(null)
          }}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          placeholder="Your answer"
          disabled={!target || solved}
        />
        <button
          className="btn btn--primary"
          onClick={submit}
          disabled={!target || solved || checking || !guess.trim()}
        >
          {checking ? '…' : 'Submit'}
        </button>
      </div>

      <div className="actions">
        <button
          className="btn"
          onClick={() => setDrawing((d) => d + 1)}
          disabled={!target}
          title="Redraw the same word with a different layout"
        >
          ↻ Re-roll drawing
        </button>
        <button className="btn" onClick={() => setRevealed(true)} disabled={!target || solved}>
          Reveal
        </button>
        <button className="btn btn--push" onClick={nextWord} disabled={!pool}>
          New word
        </button>
      </div>

      {verdict === 'correct' && (
        <p className="note note--ok">
          Correct — it&apos;s <strong>{target?.word}</strong>.
        </p>
      )}
      {verdict === 'homophone' && (
        <p className="note note--ok">
          Close enough — &ldquo;{attempted}&rdquo; sounds the same. The word was{' '}
          <strong>{target?.word}</strong>.
        </p>
      )}
      {verdict === 'wrong' && (
        <p className="note note--error">Not &ldquo;{attempted}&rdquo; — try again.</p>
      )}
      {revealed && verdict !== 'correct' && verdict !== 'homophone' && (
        <p className="note">
          The word was <strong>{target?.word}</strong> (<code>{target?.ipa}</code>).
        </p>
      )}
    </div>
  )
}
