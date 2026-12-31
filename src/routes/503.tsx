import { createFileRoute } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { Maintenance } from '#shared/router'
import { buildErrorHead } from '#shared/seo'

const Page = () => <Maintenance />

export const Route = createFileRoute('/503')({
  head: () => buildErrorHead(t('errors.maintenanceTitle')),
  component: Page,
})
