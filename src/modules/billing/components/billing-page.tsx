import type { SkillView } from '#modules/skill'
import type { Session } from '#shared/backend'
import { t } from '#shared/i18n'
import { AccountPage, AppBar, BackButton } from '#shared/layout'

import { describeSkillNews, readPlanState } from '../billing.service'
import { useToday } from '../hooks/use-today'
import { DevicesSection } from './devices-section'
import { NoPlan } from './no-plan'
import { PapersSection } from './papers-section'
import { PlanSection } from './plan-section'
import { StopSection } from './stop-section'
import { SubscriberCard } from './subscriber-card'

type BillingPageProps = {
  skills: readonly SkillView[]
}

type BillingProps = BillingPageProps & {
  session: Session
}

/** The receipts and the contract, for who has or had a plan. */
const Papers = ({ session }: { session: Session }) => {
  const { subscription } = session

  if (subscription === null) return null

  return (
    <PapersSection
      session={session}
      subscription={subscription}
    />
  )
}

const Leaving = ({ session, today }: { session: Session; today: string }) => {
  const { subscription } = session
  const state = readPlanState(session, today)

  if (subscription === null || state === null) return null

  return (
    <StopSection
      subscription={subscription}
      state={state}
      today={today}
    />
  )
}

const Billing = ({ session, skills }: BillingProps) => {
  const today = useToday()

  const { subscription } = session
  const state = readPlanState(session, today)

  const plan = subscription !== null && state !== null && (
    <PlanSection
      session={session}
      subscription={subscription}
      state={state}
      today={today}
      skillCount={skills.length}
      skillNews={describeSkillNews(skills)}
    />
  )

  return (
    <>
      <AppBar
        title={t('billing.title')}
        object={<SubscriberCard />}
        back={<BackButton to="/minhas-skills" />}
      />

      {plan}

      {plan === false && <NoPlan />}

      <div className="grid gap-3 px-gutter pb-12 lg:px-7 xl:grid-cols-3">
        <Papers session={session} />

        <DevicesSection devices={session.devices} />

        <Leaving
          session={session}
          today={today}
        />
      </div>
    </>
  )
}

/** The subscription: the plan first, then its papers and where it is used. */
export const BillingPage = ({ skills }: BillingPageProps) => {
  return (
    <AccountPage isFull>
      {(session) => (
        <Billing
          session={session}
          skills={skills}
        />
      )}
    </AccountPage>
  )
}
