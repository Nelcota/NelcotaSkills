import { createFileRoute } from '@tanstack/react-router'

import { InboxPage } from '#modules/inbox'
import { t } from '#shared/i18n'

export const Route = createFileRoute('/caixa-de-entrada')({
  head: () => ({
    meta: [
      { title: t('app.pageTitle', { title: t('inbox.title') }) },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: InboxPage,
})
