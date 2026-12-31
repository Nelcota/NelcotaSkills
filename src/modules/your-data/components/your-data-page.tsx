import { useState } from 'react'

import { readPlanState, useToday } from '#modules/billing'
import { type Session, useSession } from '#shared/backend'
import { focusTitle } from '#shared/form'
import { t } from '#shared/i18n'
import { AccountPage, AppBar, BackButton, BackStep } from '#shared/layout'

import { AccountDeleted } from './account-deleted'
import { DataLinks } from './data-links'
import { DeleteAccount } from './delete-account'
import { ExportData } from './export-data'
import { KeptData } from './kept-data'
import { SubscriptionFirst } from './subscription-first'

type YourDataProps = {
  session: Session
  onLeaving: (isLeaving: boolean) => void
}

type StepProps = YourDataProps & {
  isDeleting: boolean
  onStep: (isDeleting: boolean) => void
}

const Step = ({ session, isDeleting, onStep, onLeaving }: StepProps) => {
  const state = readPlanState(session, useToday())

  if (!isDeleting) {
    return (
      <>
        <ExportData session={session} />

        <DataLinks />

        <section className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 px-6">
          <p className="text-note text-muted">{t('yourData.deleteText')}</p>

          <button
            type="button"
            onClick={() => onStep(true)}
            className="min-h-11 text-danger hover:underline"
          >
            {t('yourData.delete')}
          </button>
        </section>
      </>
    )
  }

  if (state === 'active' || state === 'past-due') {
    return <SubscriptionFirst />
  }

  return (
    <DeleteAccount
      account={session.account}
      onKeep={() => onStep(false)}
      onLeaving={onLeaving}
    />
  )
}

const YourData = ({ session, onLeaving }: YourDataProps) => {
  const [isDeleting, setIsDeleting] = useState(false)

  const goTo = (next: boolean) => {
    setIsDeleting(next)
    focusTitle()
  }

  const step = (
    <div className="grid min-w-0 gap-3">
      <Step
        session={session}
        isDeleting={isDeleting}
        onStep={goTo}
        onLeaving={onLeaving}
      />
    </div>
  )

  return (
    <>
      <AppBar
        title={t(isDeleting ? 'yourData.deleteTitle' : 'yourData.title')}
        back={
          isDeleting ? (
            <BackStep onBack={() => goTo(false)} />
          ) : (
            <BackButton to="/configuracoes" />
          )
        }
      />

      <div
        className={`grid gap-3 px-gutter pb-12 lg:px-7 ${isDeleting ? 'xl:grid-cols-3 xl:*:col-span-2' : ''}`}
      >
        {!isDeleting && <KeptData session={session} />}
        {step}
      </div>
    </>
  )
}

/** The person's own data: to take a copy of it, or to have it deleted. */
export const YourDataPage = () => {
  const session = useSession()
  const [leaving, setLeaving] = useState<string | null>(null)

  // With the account gone nobody is signed in, and this page says so instead of asking to sign in.
  if (session === null && leaving !== null) return <AccountDeleted email={leaving} />

  return (
    <AccountPage isFull>
      {(current) => (
        <YourData
          session={current}
          onLeaving={(isLeaving) => setLeaving(isLeaving ? current.account.email : null)}
        />
      )}
    </AccountPage>
  )
}
