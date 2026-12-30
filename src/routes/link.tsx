import { createFileRoute } from '@tanstack/react-router'

import { z } from '#contract'
import { LinkPage } from '#modules/account'
import { t } from '#shared/i18n'
import { codeParamSchema } from '#shared/router'

const Page = () => {
  const { codigo } = Route.useSearch()

  return <LinkPage token={codigo} />
}

export const Route = createFileRoute('/link')({
  validateSearch: z.object({ codigo: codeParamSchema }),
  head: () => ({
    meta: [
      { title: t('app.pageTitle', { title: t('account.linkTitle') }) },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: Page,
})
