import { createFileRoute } from '@tanstack/react-router'

import { LegalPage, PRIVACY } from '#modules/legal'
import { t } from '#shared/i18n'
import { buildPageHead } from '#shared/seo'

export const Route = createFileRoute('/privacidade')({
  head: () =>
    buildPageHead({
      path: PRIVACY.path,
      title: t('app.pageTitle', { title: t(PRIVACY.title) }),
      description: t(PRIVACY.lead),
    }),
  component: () => <LegalPage document={PRIVACY} />,
})
