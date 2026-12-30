import { createFileRoute } from '@tanstack/react-router'

import { ContractPage } from '#modules/paper'
import { t } from '#shared/i18n'
import { buildAccountHead } from '#shared/seo'

export const Route = createFileRoute('/assinatura/contrato')({
  head: () => buildAccountHead(t('paper.contractTitle')),
  component: ContractPage,
})
