import { createFileRoute } from '@tanstack/react-router'

import { YourDataPage } from '#modules/your-data'
import { t } from '#shared/i18n'
import { buildAccountHead } from '#shared/seo'

export const Route = createFileRoute('/seus-dados')({
  head: () => buildAccountHead(t('yourData.title')),
  component: YourDataPage,
})
