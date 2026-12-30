import { createFileRoute } from '@tanstack/react-router'

import { CancelPage } from '#modules/billing'
import { t } from '#shared/i18n'
import { buildAccountHead } from '#shared/seo'

export const Route = createFileRoute('/assinatura/cancelar')({
  head: () => buildAccountHead(t('billing.cancelTitle')),
  component: CancelPage,
})
