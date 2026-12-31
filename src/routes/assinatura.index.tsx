import { createFileRoute } from '@tanstack/react-router'

import { BillingPage } from '#modules/billing'
import { getSkills } from '#modules/skill'
import { t } from '#shared/i18n'
import { buildAccountHead } from '#shared/seo'

const Page = () => {
  return <BillingPage skills={Route.useLoaderData()} />
}

export const Route = createFileRoute('/assinatura/')({
  loader: () => getSkills(),
  head: () => buildAccountHead(t('billing.title')),
  component: Page,
})
