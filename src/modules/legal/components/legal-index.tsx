import { useId, useState } from 'react'

import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import type { LegalSection } from '../legal.types'

type LegalIndexProps = {
  sections: readonly LegalSection[]
  /** The section being read. */
  current: string | null
}

/** The sections of the page: always there beside the text, behind a button on a phone. */
export const LegalIndex = ({ sections, current }: LegalIndexProps) => {
  const id = useId()
  const [isOpen, setIsOpen] = useState(false)

  return (
    <nav
      aria-label={t('legal.onThisPage')}
      className="max-lg:tile max-lg:px-5 lg:sticky lg:top-10 print:hidden"
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => setIsOpen(!isOpen)}
        className="flex min-h-13 w-full items-center justify-between font-medium lg:hidden"
      >
        {t('legal.onThisPage')}

        <Icon
          name="down"
          className={`size-5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      <ol
        id={id}
        className={`max-lg:pb-3 ${isOpen ? '' : 'max-lg:hidden'}`}
      >
        {sections.map((section) => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              aria-current={section.id === current ? 'true' : undefined}
              onClick={() => setIsOpen(false)}
              className="flex min-h-11 items-center py-1.5 text-muted transition-colors hover:text-text aria-current:text-text lg:min-h-10 lg:border-l-2 lg:border-lift-chosen lg:pl-5 lg:text-note lg:aria-current:border-accent"
            >
              {t(section.title)}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}
