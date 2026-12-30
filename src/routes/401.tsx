import { createFileRoute } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { SessionEnded } from '#shared/router'
import { buildErrorHead } from '#shared/seo'

const Page = () => <SessionEnded />

export const Route = createFileRoute('/401')({
  head: () => buildErrorHead(t('errors.sessionTitle')),
  component: Page,
})
