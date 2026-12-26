import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { REPOSITORY_URL } from '#contract'
import { t } from '#shared/i18n'
import { type HomeSection, sectionLink } from '#shared/router'
import { Logo } from '#shared/ui'

/**
 * The year the site was built, set by Vite. Reading the clock here would give the visitor's year,
 * which differs from the prerendered page after New Year and breaks hydration. Tests run without
 * Vite, so they fall back to the clock.
 */
const readBuildYear = () => {
  const year = Number(import.meta.env['BUILD_YEAR'])

  if (!Number.isInteger(year) || year <= 0) return new Date().getFullYear()

  return year
}

const CURRENT_YEAR = readBuildYear()

const SITE_LINKS = [
  { id: 'skills', label: 'app.catalogLink' },
  { id: 'como-usar', label: 'app.howToLink' },
  { id: 'duvidas', label: 'app.questionsLink' },
] as const satisfies readonly { id: HomeSection; label: string }[]

const LINK = 'flex min-h-11 items-center transition-colors hover:text-text lg:min-h-8.5'

const COLUMN_TITLE = 'mb-3 text-headline text-text'

const SiteColumn = () => {
  return (
    <div>
      <p className={COLUMN_TITLE}>{t('app.siteColumn')}</p>

      <ul>
        {SITE_LINKS.map((link) => (
          <li key={link.id}>
            <Link
              {...sectionLink(link.id)}
              className={LINK}
            >
              {t(link.label)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

const ProjectColumn = () => {
  return (
    <div>
      <p className={COLUMN_TITLE}>{t('app.projectColumn')}</p>

      <ul>
        <li>
          <a
            href={REPOSITORY_URL}
            className={LINK}
          >
            {t('app.github')}
          </a>
        </li>

        <li>
          <a
            href="/llms.txt"
            className={LINK}
          >
            {t('app.llmsLink')}
          </a>
        </li>
      </ul>
    </div>
  )
}

const AgentsColumn = () => {
  return (
    <div>
      <p className={COLUMN_TITLE}>{t('app.agentsColumn')}</p>

      <p className="leading-8.5">{t('app.agentsList')}</p>
    </div>
  )
}

type SiteFooterProps = {
  /** The skills by category, one column each. */
  skills?: ReactNode
  /** The install command of one skill to start with. */
  install?: ReactNode
}

/** The map of the site in a tray that runs off the bottom of the page, over the glow. */
export const SiteFooter = ({ skills, install }: SiteFooterProps) => {
  return (
    <footer className="tray mt-section rounded-b-none pb-10 lg:pb-10">
      <div className="rounded-card border border-border bg-card px-6 py-11 text-label text-text-muted lg:px-10 lg:pt-24 lg:pb-15">
        <nav
          aria-label={t('app.footerNavigation')}
          className="grid grid-cols-2 gap-x-8 gap-y-9 lg:grid-cols-4 lg:gap-y-14 xl:grid-cols-[21.375rem_repeat(4,minmax(0,1fr))]"
        >
          <div className="flex flex-col gap-8 max-lg:col-span-2 lg:max-xl:col-span-4 xl:row-span-2 xl:justify-between">
            <div>
              <Logo className="size-9 text-text" />

              <p className="mt-5 max-w-72">{t('app.footerNote')}</p>
            </div>

            {install}
          </div>

          {skills}

          <SiteColumn />

          <ProjectColumn />

          <AgentsColumn />

          <p className="self-end leading-relaxed">
            <span className="block">{t('app.license')}</span>

            {t('app.copyright', { year: CURRENT_YEAR })}
          </p>
        </nav>
      </div>
    </footer>
  )
}
