import { createFileRoute } from '@tanstack/react-router'

import { SettingsPage } from '#modules/settings'
import { t } from '#shared/i18n'
import { buildAccountHead } from '#shared/seo'

export const Route = createFileRoute('/configuracoes')({
  head: () => buildAccountHead(t('app.settings')),
  component: SettingsPage,
})
