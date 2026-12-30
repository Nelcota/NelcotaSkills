import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { t } from '#shared/i18n'
import { Blades, Logo, RichText, ToDefine } from '#shared/ui'

const Company = () => {
  return (
    <RichText
      message="inbox.companyLine"
      parts={{
        company: (
          <ToDefine
            what="inbox.defineCompany"
            isPaper
          />
        ),
        address: (
          <ToDefine
            what="inbox.defineAddress"
            isPaper
          />
        ),
      }}
    />
  )
}

type FooterLinesProps = {
  /** The way out of the messages the person chose to get. The others always arrive. */
  hasWayOut: boolean
}

const FooterLines = ({ hasWayOut }: FooterLinesProps) => {
  return (
    <footer className="mx-auto mt-7 grid max-w-140 gap-1 text-center text-note text-paper-muted">
      <p>
        {t('inbox.needHelp')}{' '}
        <Link
          to="/ajuda"
          className="text-ink text-link"
        >
          {t('inbox.talk')}
        </Link>
      </p>

      {hasWayOut && (
        <p>
          <Link
            to="/configuracoes"
            className="text-ink text-link"
          >
            {t('inbox.wayOut')}
          </Link>
        </p>
      )}

      <p>
        <Company />
      </p>
    </footer>
  )
}

type EmailTopProps = {
  title: string
}

/**
 * The brand and the title on graphite. In a real e-mail the light is a picture behind solid
 * graphite: many readers block pictures, and then the words and the color stay.
 */
const EmailTop = ({ title }: EmailTopProps) => {
  return (
    <header className="relative isolate overflow-hidden bg-panel px-6 pt-7 pb-8 text-light md:px-10 md:pt-9 md:pb-10">
      <Blades isWarm />

      <p className="flex items-center gap-2.5 font-semibold">
        <Logo className="size-6" />

        {t('app.name')}
      </p>

      <h3 className="mt-14 max-w-form text-title text-balance md:mt-20">{title}</h3>
    </header>
  )
}

type EmailFrameProps = {
  title: string
  children?: ReactNode
  hasWayOut?: boolean
}

/** What every e-mail shares: the top with the brand, the white page and who sends it. */
export const EmailFrame = ({ title, children, hasWayOut = false }: EmailFrameProps) => {
  return (
    <div className="bg-cream px-3 pt-5 pb-8 text-ink md:px-8 md:py-10">
      <article className="mx-auto max-w-140 overflow-hidden rounded-panel bg-white">
        <EmailTop title={title} />

        <div className="px-6 pt-7 pb-8 md:px-10 md:pt-9 md:pb-10">{children}</div>
      </article>

      <FooterLines hasWayOut={hasWayOut} />
    </div>
  )
}
