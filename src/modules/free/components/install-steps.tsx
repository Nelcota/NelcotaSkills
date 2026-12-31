import { useState, type ReactNode } from 'react'

import { t } from '#shared/i18n'
import { PasteWindow, Segments } from '#shared/ui'

import { installText } from '../free.service'
import type { FreeSkill } from '../free.types'
import { InstallText } from './install-text'

/** Asking the assistant to install it, or typing the command. */
type Way = 'command' | 'request'

type InstallStepsProps = {
  skill: FreeSkill
}

type StepProps = {
  title: string
  /** Its place, from 0. */
  index: number
  /** The step the person is in. */
  current: number
  /** What to do with the text. */
  hint: string
  className?: string
  children: ReactNode
}

/** One of the steps. Its line fills once the person gets to it. */
const Step = ({ title, index, current, hint, className = '', children }: StepProps) => {
  return (
    <li
      aria-current={index === current ? 'step' : undefined}
      className={`flex min-w-0 flex-col ${className}`}
    >
      <span
        aria-hidden="true"
        data-lit={index <= current}
        className="step-track"
      />

      <h3
        className={`text-subheading transition-colors duration-300 ${index === current ? 'text-accent' : ''}`}
      >
        {title}
      </h3>

      <p className="mt-1 mb-6 text-muted">{hint}</p>

      {children}
    </li>
  )
}

type HeadingProps = {
  way: Way
  onChoose: (way: Way) => void
}

/** What the block is for, and the two ways to do it. */
const Heading = ({ way, onChoose }: HeadingProps) => {
  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
      <h2
        id="install-title"
        className="text-heading"
      >
        {t('free.how')}
      </h2>

      <Segments
        label={t('free.how')}
        isLabelHidden
        name="way"
        options={[
          { value: 'request', name: t('free.askAssistant') },
          { value: 'command', name: t('free.command') },
        ]}
        chosen={way}
        onChoose={onChoose}
      />
    </div>
  )
}

/** Installing the skill: paste the text where it belongs, then try it. Copying lights the next step. */
export const InstallSteps = ({ skill }: InstallStepsProps) => {
  const [way, setWay] = useState<Way>('request')
  const [step, setStep] = useState(0)

  const isRequest = way === 'request'

  return (
    <section
      aria-labelledby="install-title"
      className="pt-12 lg:pt-16"
    >
      <Heading
        way={way}
        onChoose={setWay}
      />

      <ol className="grid gap-x-3 gap-y-12 lg:grid-cols-3">
        <Step
          title={t('free.stepPaste')}
          index={0}
          current={step}
          hint={t(isRequest ? 'free.pasteAssistant' : 'free.pasteTerminal')}
          className="lg:col-span-2"
        >
          <InstallText
            key={way}
            text={installText(skill.name, isRequest)}
            place={isRequest ? 'chat' : 'terminal'}
            onCopied={() => setStep(1)}
          />
        </Step>

        <Step
          title={t('free.stepTry')}
          index={1}
          current={step}
          hint={t('free.tryHint')}
        >
          <PasteWindow
            place="chat"
            text={t(skill.request)}
            label={t('paste.copyRequest')}
            onCopy={() => setStep(1)}
          />
        </Step>
      </ol>
    </section>
  )
}
