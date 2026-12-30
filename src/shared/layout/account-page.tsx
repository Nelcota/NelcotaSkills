import { Navigate, useLocation } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'

import { type Session, readSettings, useIsReady, useSession } from '#shared/backend'
import { t } from '#shared/i18n'
import { useSessionProblem } from '#shared/router'
import { useSaveTheme, useTone } from '#shared/theme'
import { Spinner } from '#shared/ui'

import { AccountSidebar } from './account-sidebar'
import { AgentRail } from './agent-rail'
import { FirstPaint } from './first-paint'
import { MenuToggle } from './menu-toggle'
import { RailFoot } from './rail-foot'
import { useSideMenu } from './use-side-menu'

type AccountPageProps = {
  children: (session: Session) => ReactNode
  /** The page goes from edge to edge and brings its own `AppBar`. */
  isFull?: boolean
}

const Waiting = () => {
  return (
    <p className="flex items-center gap-3 text-muted">
      <Spinner />

      {t('app.loading')}
    </p>
  )
}

/**
 * Built once: Navigate goes again whenever its props change, and the address changes while it goes.
 */
const SignInFirst = () => {
  const { href } = useLocation()
  const [door] = useState(
    <Navigate
      to="/entrar"
      search={{ voltar: href }}
      replace
    />,
  )

  return door
}

type RailProps = {
  session: Session | null
}

/** The narrow column: the agents at the top, what is new and the person at the end. */
const Rail = ({ session }: RailProps) => {
  if (session === null) return <AgentRail devices={[]} />

  return (
    <>
      <AgentRail devices={session.devices} />

      <RailFoot account={session.account} />
    </>
  )
}

/** The menu, the narrow column and the page beside them. */
const AccountShell = ({ children, isFull = false }: AccountPageProps) => {
  const session = useSession()
  const menu = useSideMenu()
  const tone = useTone()

  useSaveTheme()

  return (
    <div
      className="side-shell"
      data-menu={menu.isOpen ? 'open' : 'closed'}
      data-moving={menu.isMoving}
      data-tone={tone}
      data-calm={readSettings(session).isCalm}
      // FirstPaint may have changed the tone and the menu before React arrived.
      suppressHydrationWarning
    >
      <FirstPaint />

      <AccountSidebar account={session?.account} />

      <MenuToggle
        isOpen={menu.isOpen}
        onToggle={menu.toggle}
      />

      <Rail session={session} />

      <div className="side-beside relative isolate">
        <main
          id="content"
          className={
            isFull ? 'flex flex-col lg:min-h-[inherit]' : 'page pt-8 pb-16 lg:pt-10 print:p-0'
          }
        >
          {session === null ? <Waiting /> : children(session)}
        </main>
      </div>
    </div>
  )
}

/**
 * A page of the customer's area. The prerendered page and the first paint do not know who is
 * signed in, so they wait; a visitor who is not goes to sign in and comes back here.
 */
export const AccountPage = (props: AccountPageProps) => {
  const isReady = useIsReady()
  const problem = useSessionProblem()
  const session = useSession()

  if (problem !== null) return problem

  if (isReady && session === null) return <SignInFirst />

  return <AccountShell {...props} />
}
