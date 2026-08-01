import { LESSONS, lessonById, lessonIndex } from './lessons'
import { LessonGlyph } from './LessonGlyph'
import { LessonQuiz } from './LessonQuiz'
import type { Block, Lesson } from './lessonTypes'

function Masthead({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <header className="masthead">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="wordmark">
          <span className="wordmark__mark" aria-hidden="true" />
          {title}
        </h1>
      </div>
      <a className="navlink" href="/?generator">
        ← Generator
      </a>
    </header>
  )
}

function BlockView({ block, id }: { block: Block; id: string }) {
  switch (block.kind) {
    case 'note':
      return <p className="lesson__note">{block.text}</p>

    case 'glyph':
      return (
        <figure className="lesson__figure">
          <div className="stage">
            <LessonGlyph
              ipa={block.ipa}
              accent={block.accent}
              startIndicator={block.startIndicator}
              seed={block.seed}
              idPrefix={id}
            />
          </div>
          {block.caption && <figcaption className="lesson__caption">{block.caption}</figcaption>}
        </figure>
      )

    case 'compare':
      return (
        <figure className="lesson__figure">
          <div className="glyphrow">
            {block.items.map((item, i) => (
              <div className="glyphrow__item" key={`${item.ipa}-${item.label}-${i}`}>
                <div className="glyphrow__glyph">
                  <LessonGlyph
                    ipa={item.ipa}
                    accent={item.accent}
                    startIndicator={item.startIndicator}
                    seed={item.seed}
                    idPrefix={`${id}-${i}`}
                    className="glyphrow__svg"
                  />
                </div>
                <span className="glyphrow__label">{item.label}</span>
              </div>
            ))}
          </div>
          {block.caption && <figcaption className="lesson__caption">{block.caption}</figcaption>}
        </figure>
      )

    case 'table':
      return (
        <div className="lesson__tablewrap">
          <table className="lesson__table">
            <thead>
              <tr>
                {block.head.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row.join('|')}>
                  {row.map((cell, i) => (
                    <td key={i}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
  }
}

function LessonView({ lesson }: { lesson: Lesson }) {
  const n = lessonIndex(lesson.id)
  const prev = LESSONS[n - 1]
  const next = LESSONS[n + 1]

  return (
    <div className="page">
      <div className="page__inner">
        <Masthead eyebrow={`Lesson ${n + 1} of ${LESSONS.length}`} title={lesson.title} />

        <div>
          <p className="lede">{lesson.lede}</p>
          <p className="lesson__cite">SPEC {lesson.spec}</p>
        </div>

        {lesson.blocks.map((block, i) => (
          <BlockView key={i} block={block} id={`l-${lesson.id}-${i}`} />
        ))}

        <LessonQuiz lesson={lesson} />

        <nav className="lesson__nav">
          {prev ? (
            <a className="navlink" href={`/?learn=${prev.id}`}>
              ← {prev.title}
            </a>
          ) : (
            <a className="navlink" href="/?learn">
              ← All lessons
            </a>
          )}
          {next && (
            <a className="navlink" href={`/?learn=${next.id}`}>
              {next.title} →
            </a>
          )}
        </nav>
      </div>
    </div>
  )
}

function LessonIndexView() {
  return (
    <div className="page">
      <div className="page__inner">
        <Masthead eyebrow="Read the script" title="Learn Gallifreyan" />

        <p className="lede">
          Short lessons, mostly pictures. Each one adds a single idea and quizzes you on it before
          moving on — no phonetics needed, every sound is introduced by the letters that spell it.
          Start at the top, or jump to <a href="/?learn=alphabet">the alphabet chart</a> to see every
          letter next to its glyph.
        </p>

        <ol className="index">
          {LESSONS.map((lesson, i) => (
            <li className="index__item" key={lesson.id}>
              <a className="index__link" href={`/?learn=${lesson.id}`}>
                <span className="index__num">{String(i + 1).padStart(2, '0')}</span>
                <span className="index__body">
                  <span className="index__title">{lesson.title}</span>
                  <span className="index__lede">{lesson.lede}</span>
                </span>
                <span className="index__cite">{lesson.spec}</span>
              </a>
            </li>
          ))}
        </ol>

        <p className="note">
          Already fluent? Try <a href="/?guess">Guess the word</a>.
        </p>
      </div>
    </div>
  )
}

/** ?learn → the index; ?learn=<id> → that lesson. Everything stays unlocked. */
export function LearnPage() {
  const id = new URLSearchParams(window.location.search).get('learn')
  const lesson = id ? lessonById(id) : undefined
  return lesson ? <LessonView lesson={lesson} /> : <LessonIndexView />
}
