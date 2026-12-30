import { createFileRoute } from '@tanstack/react-router'

import { z } from '#contract'
import { SignInPage } from '#modules/account'
import { t } from '#shared/i18n'
import { buildPageHead } from '#shared/seo'

const Page = () => {
  const { voltar } = Route.useSearch()

  return <SignInPage returnTo={voltar} />
}

export const Route = createFileRoute('/entrar')({
  validateSearch: z.object({ voltar: z.string().startsWith('/').optional().catch(undefined) }),
  head: () =>
    buildPageHead({
      path: '/entrar',
      title: t('app.pageTitle', { title: t('account.signInTitle') }),
      description: t('account.signInDescription'),
    }),
  component: Page,
})
