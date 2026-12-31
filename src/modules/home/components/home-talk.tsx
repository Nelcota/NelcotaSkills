import { useRef, useState } from 'react'

import { t } from '#shared/i18n'
import { useArrival } from '#shared/motion'
import { ASSISTANTS, Icon } from '#shared/ui'

const STEPS = [
  { text: 'home.stepRead', isFind: false },
  { text: 'home.stepFill', isFind: false },
  { text: 'home.stepSend', isFind: false },
  { text: 'home.stepFind', isFind: true },
  { text: 'home.stepFix', isFind: false },
] as const

const stateOf = (index: number, done: number) => {
  if (index >= done) return 'waiting'

  // What was found stays in orange until it is fixed, in the next step.
  return STEPS[index]?.isFind === true && done === index + 1 ? 'found' : 'done'
}

type StepsProps = {
  /** How many are done. */
  done: number
}

const Steps = ({ done }: StepsProps) => {
  return (
    <ol className="grid gap-3.5 text-lead">
      {STEPS.map(({ text }, index) => (
        <li
          key={text}
          data-state={stateOf(index, done)}
          className="talk-step"
        >
          <i aria-hidden="true">
            <Icon
              name="check"
              className="size-4"
            />
          </i>

          <span>
            {t(text)}

            {index === 0 && (
              <code className="ml-1.5 rounded-check bg-lift-chosen px-2 py-0.5 font-mono text-note">
                {t('home.stepSkill')}
              </code>
            )}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** Where the next request would go. It is part of the drawing, so nobody can write in it. */
const AskAgain = () => {
  return (
    <div
      aria-hidden="true"
      className="mt-9 flex items-center justify-between rounded-pill bg-lift py-2 pr-2 pl-5.5 text-muted"
    >
      {t('home.askAgain')}

      <span className="grid size-10.5 place-items-center rounded-pill bg-selected text-text">
        <Icon
          name="up"
          className="size-5"
        />
      </span>
    </div>
  )
}

/** What happens after an ordinary request: the skill comes in by itself and does its part. */
export const HomeTalk = () => {
  const panel = useRef<HTMLDivElement>(null)
  const [done, setDone] = useState(0)

  useArrival(panel, {
    from: 0.2,
    length: 0.66,
    onProgress: (progress) => {
      const lean = (1 - Math.min(1, progress * 1.5)) ** 2

      if (panel.current !== null) {
        panel.current.style.transform = `perspective(1500px) rotateX(${lean * 38}deg) scale(${1 - lean * 0.1})`
      }

      setDone(Math.max(0, Math.floor(progress * (STEPS.length + 2.2) - 0.6) + 1))
    },
  })

  return (
    <section className="page pb-16">
      <p className="home-say mx-auto mb-11 max-w-form-wide text-center text-balance">
        {t('home.talk')}
      </p>

      <div
        ref={panel}
        className="home-panel mx-auto max-w-task-wide origin-top p-5 md:p-8"
      >
        <p className="talk-request mb-9">{t('home.request')}</p>

        <div className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-5">
          <img
            src={ASSISTANTS.claude.logo}
            alt={ASSISTANTS.claude.name}
            width={32}
            height={32}
          />

          <Steps done={done} />

          <p
            data-shown={done > STEPS.length}
            className="talk-answer home-say col-start-2 mt-6"
          >
            {t('home.talkDone')}
          </p>
        </div>

        <AskAgain />
      </div>
    </section>
  )
}
