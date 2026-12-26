import { TanStackDevtools } from '@tanstack/react-devtools'
import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import type { ReactNode } from 'react'

import { FooterSkills, getSkillsMenu, SkillsMenu } from '#modules/catalog'
import { InstallChip } from '#modules/install'
import { t } from '#shared/i18n'
import { CRITICAL_ASSET_LINKS, SiteFooter, SiteHeader } from '#shared/layout'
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
  const menu = Route.useLoaderData()

  useRouteFocus()

  return (
    <>
      <a
        href="#content"
        className="sr-only rounded-pill button-primary px-5 py-3 text-button focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50"
      >
        {t('app.skipToContent')}
      </a>

      <SiteHeader menu={<SkillsMenu menu={menu} />} />

      <div className="relative isolate overflow-x-clip">
        <main
          id="content"
          className="min-h-[calc(100dvh-4rem)]"
        >
          <Outlet />
        </main>

        <SiteFooter
          skills={<FooterSkills menu={menu} />}
          install={menu.featured !== null && <InstallChip name={menu.featured.name} />}
        />

        <div
          aria-hidden="true"
          className="glow absolute inset-x-0 bottom-0 -z-10 h-[min(100%,82rem)]"
        />
      </div>
    </>
  )
}

export const Route = createRootRoute({
  loader: () => getSkillsMenu(),
  head: ({ matches }) => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: '#080808' },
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
