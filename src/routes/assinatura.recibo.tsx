import { createFileRoute } from '@tanstack/react-router'

import { z } from '#contract'
import { ReceiptPage } from '#modules/paper'
import { t } from '#shared/i18n'
import { codeParamSchema } from '#shared/router'
import { buildAccountHead } from '#shared/seo'

const Page = () => {
  const { numero } = Route.useSearch()

  return <ReceiptPage id={numero} />
}

export const Route = createFileRoute('/assinatura/recibo')({
  validateSearch: z.object({ numero: codeParamSchema }),
  head: () => buildAccountHead(t('paper.receipt')),
  component: Page,
})
