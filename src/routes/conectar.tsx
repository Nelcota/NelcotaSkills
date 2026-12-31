import { createFileRoute } from '@tanstack/react-router'

import { z } from '#contract'
import { ConnectPage } from '#modules/connect'
import { t } from '#shared/i18n'
import { codeParamSchema } from '#shared/router'

export const Route = createFileRoute('/conectar')({
  // The computer that ran the command opens this page with its code.
  validateSearch: z.object({ codigo: codeParamSchema.optional() }),
  head: () => ({
    meta: [
      { title: t('app.pageTitle', { title: t('connect.title') }) },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: ConnectPage,
})
