import { t, type TranslationKey } from '#shared/i18n'
import { Icon, NotchHeading } from '#shared/ui'

const QUESTIONS: readonly (readonly [TranslationKey, TranslationKey])[] = [
  ['faq.whatQuestion', 'faq.whatAnswer'],
  ['faq.codeQuestion', 'faq.codeAnswer'],
  ['faq.nameQuestion', 'faq.nameAnswer'],
  ['faq.editedQuestion', 'faq.editedAnswer'],
  ['faq.needQuestion', 'faq.needAnswer'],
]

/**
 * The questions someone who never used a skill asks. Native disclosures sharing a name, so the
 * browser keeps one open at a time and find-in-page reaches the folded answers.
 */
export const FaqSection = () => {
  return (
    <section
      id="duvidas"
      aria-labelledby="faq-title"
      className="pt-section"
    >
      <div className="tray mt-12 lg:mt-section">
        <NotchHeading
          id="faq-title"
          title={t('faq.title')}
        />

        <div className="rounded-card border border-border bg-card px-5 py-2 lg:px-10 lg:py-3.5">
          {QUESTIONS.map(([question, answer], index) => (
            <details
              key={question}
              name="duvidas"
              open={index === 0}
              className="group border-t border-line first:border-t-0"
            >
              <summary className="flex min-h-17 list-none items-center justify-between gap-5 py-3 text-subtitle text-text transition-colors group-open:text-mint hover:text-mint [&::-webkit-details-marker]:hidden">
                {t(question)}

                <Icon
                  name="chevron"
                  className="size-5 shrink-0 text-text-muted transition-transform duration-200 group-open:rotate-90"
                />
              </summary>

              <p className="max-w-4xl pb-7 text-body text-pretty text-text-soft">{t(answer)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
