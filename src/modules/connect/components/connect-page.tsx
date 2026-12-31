import { getRouteApi, Link, Navigate, useLocation, useSearch } from '@tanstack/react-router'
import { useState } from 'react'

import { type Session, useIsReady, useSession } from '#shared/backend'
import { t } from '#shared/i18n'
import { AccountPage, BackButton, BlockPage, PageLight, StepsNav } from '#shared/layout'
import { GoOnce, useSessionProblem } from '#shared/router'
import { Spinner } from '#shared/ui'

import { InsideAccount } from '../hooks/inside-account'
import { type Connect, useConnect } from '../hooks/use-connect'
import { AuthorizeStep } from './authorize-step'
import { CommandStep } from './command-step'
import { ConnectedStep } from './connected-step'

type ConnectSessionProps = {
  session: Session
}

const root = getRouteApi('__root__')

const Later = () => {
  return (
    <nav
      aria-label={t('connect.otherWays')}
      className="flex flex-wrap justify-center gap-x-7"
    >
      <Link
        to="/ajuda"
        className="flex min-h-11 items-center text-text text-link"
      >
        {t('app.contact')}
      </Link>

      <Link
        to="/minhas-skills"
        className="flex min-h-11 items-center text-text text-link"
      >
        {t('connect.later')}
      </Link>
    </nav>
  )
}

const Step = ({ connect, email }: { connect: Connect; email: string }) => {
  const skillCount = root.useLoaderData().length
  const { step } = connect

  if (step.name === 'authorize') {
    return (
      <AuthorizeStep
        connect={connect}
        request={step.request}
        email={email}
        skillCount={skillCount}
      />
    )
  }

  if (step.name === 'connected') {
    return (
      <ConnectedStep
        device={step.device}
        skillCount={skillCount}
      />
    )
  }

  return (
    <CommandStep
      connect={connect}
      email={email}
    />
  )
}

const ConnectSession = ({ session }: ConnectSessionProps) => {
  const { codigo } = useSearch({ strict: false })
  const connect = useConnect(codigo ?? null)
  // Who has just paid is on the last step of the purchase; who has a computer is in their account.
  const [isFirst] = useState(() => session.devices.length === 0)

  const step = (
    <Step
      connect={connect}
      email={session.account.email}
    />
  )

  if (!isFirst) {
    return (
      <AccountPage isFull>
        {() => (
          <InsideAccount value={true}>
            <PageLight />

            <div className="px-gutter pt-3 pb-12 lg:px-7 lg:pt-7">
              <div className="mb-4 flex">
                <BackButton to="/minhas-skills" />
              </div>

              {step}
            </div>
          </InsideAccount>
        )}
      </AccountPage>
    )
  }

  return (
    <BlockPage
      size="task"
      aside={<StepsNav current={2} />}
      footer={connect.step.name === 'command' ? <Later /> : undefined}
    >
      {step}
    </BlockPage>
  )
}

/** Connects a computer. It needs an account with a subscription that works. */
export const ConnectPage = () => {
  const isReady = useIsReady()
  const problem = useSessionProblem()
  const { href } = useLocation()
  const session = useSession()

  if (problem !== null) return problem

  if (isReady && session === null) {
    return (
      <GoOnce>
        <Navigate
          to="/entrar"
          search={{ voltar: href }}
          replace
        />
      </GoOnce>
    )
  }

  if (session === null) {
    return (
      <BlockPage size="task">
        <h1 className="mb-4 text-center text-block text-balance">{t('connect.heading')}</h1>

        <p className="flex items-center justify-center gap-3 text-muted">
          <Spinner />

          {t('app.loading')}
        </p>
      </BlockPage>
    )
  }

  if (session.subscription === null || session.subscription.status === 'ended') {
    return (
      <GoOnce>
        <Navigate
          to="/assinar"
          replace
        />
      </GoOnce>
    )
  }

  return <ConnectSession session={session} />
}
