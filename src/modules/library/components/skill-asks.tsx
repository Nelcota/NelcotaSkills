import { t } from '#shared/i18n'
import { Icon, useCopy } from '#shared/ui'

type AskProps = {
  ask: string
}

/** One request. The whole line copies it. */
const Ask = ({ ask }: AskProps) => {
  const { isCopied, copy } = useCopy()

  return (
    <button
      type="button"
      onClick={() => void copy(ask)}
      className="group flex min-h-15 w-full items-center justify-between gap-4 py-2.5 text-left max-sm:flex-wrap max-sm:justify-end"
    >
      <span className="min-w-0 flex-1 basis-32">{ask}</span>

      <span
        aria-live="polite"
        className={`${isCopied ? 'just-copied' : ''} flex min-h-10 shrink-0 items-center gap-2 rounded-pill px-4 text-note font-medium transition-colors ${isCopied ? 'bg-light text-ink' : 'bg-lift group-hover:bg-lift-chosen'}`}
      >
        <Icon
          name={isCopied ? 'check' : 'copy'}
          className="size-4.5"
        />

        {t(isCopied ? 'ui.copied' : 'ui.copy')}
      </span>
    </button>
  )
}

type SkillAsksProps = {
  asks: readonly string[]
  title?: string
  /** Side by side on a wide screen, in the three columns of the page. */
  isRow?: boolean
}

/** Requests ready to paste in the assistant: a click copies one. */
export const SkillAsks = ({ asks, title, isRow = false }: SkillAsksProps) => {
  const inset = isRow ? 'px-6' : ''

  return (
    <section>
      <h3
        className={`mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4 font-semibold ${inset}`}
      >
        {title ?? t('library.asks')}

        <span className={`text-note font-normal ${isRow ? 'text-info' : 'text-muted'}`}>
          {t('library.asksHint')}
        </span>
      </h3>

      <ul className={isRow ? 'grid xl:grid-cols-3 xl:gap-x-3' : ''}>
        {asks.map((ask) => (
          <li
            key={ask}
            className={inset}
          >
            <Ask ask={ask} />
          </li>
        ))}
      </ul>
    </section>
  )
}
