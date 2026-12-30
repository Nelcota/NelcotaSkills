import { createFileRoute } from '@tanstack/react-router'

import { SignUpPage } from '#modules/account'
import { t } from '#shared/i18n'
import { planSearchSchema } from '#shared/router'
import { buildPageHead } from '#shared/seo'

export const Route = createFileRoute('/criar-conta')({
  validateSearch: planSearchSchema,
  head: () =>
    buildPageHead({
      path: '/criar-conta',
      title: t('app.pageTitle', { title: t('account.signUpTitle') }),
      description: t('account.signUpDescription'),
    }),
  component: SignUpPage,
})
