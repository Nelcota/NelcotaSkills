import { createFileRoute } from '@tanstack/react-router'

import { z } from '#contract'
import { ReceiptsPage } from '#modules/billing'
import { t } from '#shared/i18n'
import { buildAccountHead } from '#shared/seo'

const daySchema = z.iso.date().optional().catch(undefined)

const Page = () => {
  return <ReceiptsPage search={Route.useSearch()} />
}

export const Route = createFileRoute('/assinatura/recibos')({
  validateSearch: z.object({
    de: daySchema,
    ate: daySchema,
    forma: z.enum(['pix', 'cartao']).optional().catch(undefined),
  }),
  head: () => buildAccountHead(t('billing.receipts')),
  component: Page,
})
