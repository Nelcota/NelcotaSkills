import { createFileRoute } from '@tanstack/react-router'

import { CheckoutPage } from '#modules/checkout'
import { t } from '#shared/i18n'
import { planSearchSchema } from '#shared/router'

export const Route = createFileRoute('/assinar')({
  validateSearch: planSearchSchema,
  head: () => ({
    meta: [
      { title: t('app.pageTitle', { title: t('checkout.title') }) },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: CheckoutPage,
})
