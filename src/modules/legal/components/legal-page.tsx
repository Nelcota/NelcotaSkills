import { getRouteApi } from '@tanstack/react-router'
import { useMemo } from 'react'

import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'
import { SitePage } from '#shared/layout'

import { useCurrentSection } from '../hooks/use-current-section'
import type { LegalDocument, LegalSection } from '../legal.types'
import { LegalBlock } from './legal-block'
import { LegalIndex } from './legal-index'
import { LegalTabs } from './legal-tabs'

const root = getRouteApi('__root__')

const CLOSING_ID = 'fim-do-texto'

type SectionProps = {
  section: LegalSection
}

const Section = ({ section }: SectionProps) => {
  return (
    <section
      id={section.id}
      className="legal-section scroll-mt-10 print:break-inside-avoid"
    >
      <h2 className="text-heading">{t(section.title)}</h2>

      <p className="mt-3 text-subheading text-pretty">{t(section.summary)}</p>

      <div className="mt-5 grid gap-4 leading-relaxed text-muted">
        {section.blocks.map((block, index) => (
          <LegalBlock
            // The blocks of a section never change places.
            key={`${section.id}-${String(index)}`}
            block={block}
          />
        ))}
      </div>
    </section>
  )
}

type BodyProps = {
  sections: readonly LegalSection[]
}

const Body = ({ sections }: BodyProps) => {
  const ids = useMemo(() => sections.map(({ id }) => id), [sections])
  const current = useCurrentSection(ids, CLOSING_ID)

  return (
    <div className="mt-12 grid gap-12 lg:mt-24 lg:grid-cols-[15rem_minmax(0,42.5rem)] lg:items-start lg:justify-between lg:gap-16 print:mt-9 print:block">
      <LegalIndex
        sections={sections}
        current={current}
      />

      <article className="grid gap-16 lg:gap-20 print:gap-9">
        {sections.map((section) => (
          <Section
            key={section.id}
            section={section}
          />
        ))}

        <p
          id={CLOSING_ID}
          className="text-note text-muted"
        >
          {t('legal.closing')}
        </p>
      </article>
    </div>
  )
}

type LegalPageProps = {
  document: LegalDocument
}

/** The terms, the privacy page and the refund page. */
export const LegalPage = ({ document }: LegalPageProps) => {
  return (
    <SitePage
      skills={root.useLoaderData()}
      isLit
    >
      <div className="page pt-10 pb-24 lg:pt-16 lg:pb-32 print:p-0">
        <LegalTabs />

        <header className="mt-12 text-center lg:mt-16 print:mt-0">
          <h1 className="text-hero text-balance print:text-title">{t(document.title)}</h1>

          <p className="mx-auto mt-5 max-w-form-wide text-lead text-balance text-info">
            {t(document.lead)}
          </p>

          <p className="mt-3 text-note text-muted">
            {t('legal.updatedOn', { day: formatDay(document.updatedOn) })}
          </p>
        </header>

        <Body
          key={document.path}
          sections={document.sections}
        />
      </div>
    </SitePage>
  )
}
