import { t, type TranslationKey } from '#shared/i18n'
import { NotchHeading, useTabs } from '#shared/ui'

type Question = {
  id: string
  question: TranslationKey
  answer: TranslationKey
}

const QUESTIONS: readonly Question[] = [
  { id: 'faq-what', question: 'faq.whatQuestion', answer: 'faq.whatAnswer' },
  { id: 'faq-code', question: 'faq.codeQuestion', answer: 'faq.codeAnswer' },
  { id: 'faq-name', question: 'faq.nameQuestion', answer: 'faq.nameAnswer' },
  { id: 'faq-edited', question: 'faq.editedQuestion', answer: 'faq.editedAnswer' },
  { id: 'faq-need', question: 'faq.needQuestion', answer: 'faq.needAnswer' },
]

type PickerProps = {
  tabs: ReturnType<typeof useTabs>
}

const Questions = ({ tabs }: PickerProps) => {
  return (
    <div
      role="tablist"
      aria-labelledby="faq-title"
      aria-orientation="vertical"
      className="grid auto-rows-fr gap-2"
    >
      {QUESTIONS.map(({ id, question }, index) => (
        <button
          key={id}
          ref={tabs.register(index)}
          id={id}
          type="button"
          role="tab"
          aria-selected={index === tabs.selected}
          aria-controls={`${id}-answer`}
          tabIndex={index === tabs.selected ? 0 : -1}
          onClick={() => tabs.setSelected(index)}
          onKeyDown={tabs.onKeyDown}
          className="rounded-window border border-transparent px-5 py-3.5 text-left text-body text-text-muted transition-colors hover:text-text aria-selected:border-border aria-selected:bg-card aria-selected:text-text lg:px-7 lg:text-subtitle"
        >
          {t(question)}
        </button>
      ))}
    </div>
  )
}

/** Every answer is in the page, and only the chosen one shows. */
const Answers = ({ tabs }: PickerProps) => {
  return (
    <div className="flex min-h-75 flex-col justify-end rounded-card border border-border bg-card px-6 py-7 lg:min-h-100 lg:px-12 lg:py-11.5">
      {QUESTIONS.map(({ id, answer }, index) => (
        <p
          key={id}
          id={`${id}-answer`}
          role="tabpanel"
          aria-labelledby={id}
          hidden={index !== tabs.selected}
          className="animate-swap text-answer text-pretty text-text"
        >
          {t(answer)}
        </p>
      ))}
    </div>
  )
}

/** The questions someone who never used a skill asks: pick one, and its answer shows in large. */
export const FaqSection = () => {
  const tabs = useTabs(QUESTIONS.length)

  return (
    <section
      id="duvidas"
      aria-labelledby="faq-title"
      className="pt-section"
    >
      <div className="tray mt-12 grid gap-2.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-4.5">
        <NotchHeading
          id="faq-title"
          title={t('faq.title')}
        />

        <Questions tabs={tabs} />

        <Answers tabs={tabs} />
      </div>
    </section>
  )
}
