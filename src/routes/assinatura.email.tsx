import { createFileRoute } from '@tanstack/react-router'

import { EmailPage } from '#modules/billing'
import { t } from '#shared/i18n'
import { buildAccountHead } from '#shared/seo'

export const Route = createFileRoute('/assinatura/email')({
  head: () => buildAccountHead(t('billing.emailTitle')),
  component: EmailPage,
})
