import { createFileRoute } from '@tanstack/react-router'

import { LegalPage, REFUND } from '#modules/legal'
import { t } from '#shared/i18n'
import { buildPageHead } from '#shared/seo'

export const Route = createFileRoute('/reembolso')({
  head: () =>
    buildPageHead({
      path: REFUND.path,
      title: t('app.pageTitle', { title: t(REFUND.title) }),
      description: t(REFUND.lead),
    }),
  component: () => <LegalPage document={REFUND} />,
})
