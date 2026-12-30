import { Link } from '@tanstack/react-router'

import { t, type TranslationKey } from '#shared/i18n'
import { Icon } from '#shared/ui'

export type PaperLink = {
  text: TranslationKey
  to: '/ajuda' | '/assinatura' | '/assinatura/contrato' | '/reembolso' | '/termos'
}

type PaperAsideProps = {
  links: readonly PaperLink[]
}

/** What to do with the document, and where the doubts about it are answered. */
export const PaperAside = ({ links }: PaperAsideProps) => {
  return (
    <div className="tile self-start p-6 print:hidden">
      <section>
        <h2 className="text-subheading">{t('paper.keep')}</h2>

        <p className="mt-2 text-pretty text-muted">{t('paper.keepText')}</p>

        <button
          type="button"
          onClick={() => window.print()}
          className="mt-5 button button-light max-lg:w-full"
        >
          <Icon
            name="download"
            className="size-5"
          />

          {t('paper.download')}
        </button>
      </section>

      <nav
        aria-labelledby="paper-links"
        className="pt-8"
      >
        <h2
          id="paper-links"
          className="mb-1 text-muted"
        >
          {t('paper.related')}
        </h2>

        {links.map(({ text, to }) => (
          <Link
            key={text}
            to={to}
            className="flex min-h-12 items-center justify-between gap-3 hover:text-info"
          >
            {t(text)}

            <Icon
              name="chevron"
              className="size-5"
            />
          </Link>
        ))}
      </nav>
    </div>
  )
}
