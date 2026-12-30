import { createFileRoute } from '@tanstack/react-router'

import { LegalPage, TERMS } from '#modules/legal'
import { t } from '#shared/i18n'
import { buildPageHead } from '#shared/seo'

export const Route = createFileRoute('/termos')({
  head: () =>
    buildPageHead({
      path: TERMS.path,
      title: t('app.pageTitle', { title: t(TERMS.title) }),
      description: t(TERMS.lead),
    }),
  component: () => <LegalPage document={TERMS} />,
})
