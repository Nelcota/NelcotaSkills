import { createFileRoute } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { Offline } from '#shared/router'
import { buildErrorHead } from '#shared/seo'

const Page = () => <Offline />

export const Route = createFileRoute('/sem-internet')({
  head: () => buildErrorHead(t('errors.offlineTitle')),
  component: Page,
})
