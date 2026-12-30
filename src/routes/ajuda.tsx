import { createFileRoute } from '@tanstack/react-router'

import { HelpPage } from '#modules/help'
import { t } from '#shared/i18n'
import { buildPageHead } from '#shared/seo'

export const Route = createFileRoute('/ajuda')({
  head: () =>
    buildPageHead({
      path: '/ajuda',
      title: t('app.pageTitle', { title: t('app.help') }),
      description: t('help.lead'),
    }),
  component: HelpPage,
})
