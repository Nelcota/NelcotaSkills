import { useState } from 'react'

import { t } from '#shared/i18n'
import { Logo } from '#shared/ui'

import { HomeTitle } from './home-title'
import { TitleObject } from './title-object'

const QUESTIONS = [
  { question: 'home.whatQuestion', answer: 'home.whatAnswer' },
  { question: 'home.codeQuestion', answer: 'home.codeAnswer' },
  { question: 'home.realQuestion', answer: 'home.realAnswer' },
  { question: 'home.needsQuestion', answer: 'home.needsAnswer' },
  { question: 'home.cancelQuestion', answer: 'home.cancelAnswer' },
  { question: 'home.regretQuestion', answer: 'home.regretAnswer' },
] as const

type ChoicesProps = {
  asked: number
  onAsk: (index: number) => void
}

const Choices = ({ asked, onAsk }: ChoicesProps) => {
  return (
    <fieldset
      aria-label={t('home.questions')}
      className="mt-5 flex min-w-0 flex-wrap gap-2"
    >
      {QUESTIONS.map((item, index) => (
        <button
          key={item.question}
          type="button"
          aria-pressed={index === asked}
          onClick={() => onAsk(index)}
          className="min-h-11 rounded-pill bg-lift px-4 py-2 text-info transition-colors hover:bg-lift-chosen hover:text-text aria-pressed:bg-light aria-pressed:text-ink"
        >
          {t(item.question)}
        </button>
      ))}
    </fieldset>
  )
}

/** The usual questions as a conversation: a press on one asks it, and the answer comes. */
export const Questions = () => {
  const [asked, setAsked] = useState(0)

  const { question, answer } = QUESTIONS[asked] ?? QUESTIONS[0]

  return (
    <section
      id="duvidas"
      aria-labelledby="duvidas-title"
      className="page py-24 lg:py-36"
    >
      <HomeTitle id="duvidas-title">
        {t('home.questionsTitle')}
        <TitleObject kind="cursor" />
      </HomeTitle>

      <div className="home-panel mx-auto mt-11 max-w-task-wide p-5 md:p-8">
        <p
          key={question}
          className="talk-request mb-6 animate-arrive"
        >
          {t(question)}
        </p>

        <div
          aria-live="polite"
          className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-5"
        >
          <Logo className="size-8" />

          <p
            key={answer}
            className="home-say min-h-[4.2em] animate-arrive-late text-balance"
          >
            {t(answer)}
          </p>
        </div>

        <Choices
          asked={asked}
          onAsk={setAsked}
        />
      </div>
    </section>
  )
}
