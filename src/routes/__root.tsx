import { TanStackDevtools } from '@tanstack/react-devtools'
import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import type { ReactNode } from 'react'

import { getSkillLinks } from '#modules/skill'
import { t } from '#shared/i18n'
import { CRITICAL_ASSET_LINKS } from '#shared/layout'
import { useRouteFocus } from '#shared/router'
import { buildDocumentTitle, buildSiteMeta } from '#shared/seo'

// Start finds this stylesheet in its build manifest, and HeadContent links it.
import '../styles/global.css'

// Dev only: the devtools Vite plugin removes them, and this list, from the build.
const DEVTOOLS_PLUGINS = [{ name: 'TanStack Router', render: <TanStackRouterDevtoolsPanel /> }]

type DocumentProps = {
  children: ReactNode
}

const Document = ({ children }: DocumentProps) => {
  return (
    <html lang={t('app.language')}>
      <head>
        <HeadContent />
      </head>

      <body>
        {children}

        <TanStackDevtools plugins={DEVTOOLS_PLUGINS} />

        <Scripts />
      </body>
    </html>
  )
}

const Layout = () => {
  useRouteFocus()

  return (
    <>
      <a
        href="#content"
        className="sr-only button button-light focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50"
      >
        {t('app.skipToContent')}
      </a>

      <Outlet />
    </>
  )
}

export const Route = createRootRoute({
  loader: () => getSkillLinks(),
  head: ({ matches }) => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: '#111214' },
      { name: 'color-scheme', content: 'dark' },
      ...buildDocumentTitle(matches),
      { name: 'description', content: t('app.description') },
      ...buildSiteMeta(),
    ],
    links: [
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml', sizes: 'any' },
      { rel: 'icon', href: '/favicon.png', type: 'image/png', sizes: '512x512' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      ...CRITICAL_ASSET_LINKS,
    ],
  }),
  shellComponent: Document,
  component: Layout,
})
