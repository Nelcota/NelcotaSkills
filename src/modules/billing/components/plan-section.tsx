import { useState } from 'react'

import type { Session, Subscription } from '#shared/backend'
import { t } from '#shared/i18n'

import { describeDone, readPlanNews } from '../billing.service'
import type { PlanDone, PlanState } from '../billing.types'
import { ChangeMethod } from './change-method'
import { ChangePlan } from './change-plan'
import { PlanActions } from './plan-actions'
import { PlanNotice } from './plan-notice'

type Task = 'method' | 'plan'

const TASK = 'tile mx-gutter mb-3 lg:mx-7'

type PlanSectionProps = {
  session: Session
  subscription: Subscription
  state: PlanState
  today: string
  skillCount: number
  skillNews: string | null
}

type PlanCardProps = PlanSectionProps & {
  done: PlanDone | null
  onOpen: (task: Task) => void
  onDone: (done: PlanDone | null) => void
}

const PlanCard = (props: PlanCardProps) => {
  const { session, subscription, state, today, done } = props
  const news = done === null ? readPlanNews(session, today) : describeDone(done)

  return (
    <section aria-label={t('billing.planLabel')}>
      {news !== null && (
        <PlanNotice
          key={news.title}
          news={news}
          isAnswer={done !== null}
        />
      )}

      <PlanActions
        today={today}
        subscription={subscription}
        state={state}
        onChangePlan={() => props.onOpen('plan')}
        onChangeMethod={() => props.onOpen('method')}
        onDone={props.onDone}
      />
    </section>
  )
}

/** The plan as it is now. Changing it or how it is paid happens in this same place. */
export const PlanSection = (props: PlanSectionProps) => {
  const { subscription } = props

  const [task, setTask] = useState<Task | null>(null)
  const [done, setDone] = useState<PlanDone | null>(null)

  const open = (next: Task) => {
    setDone(null)
    setTask(next)
  }

  const close = (result: PlanDone | null) => {
    setDone(result)
    setTask(null)
  }

  if (task === 'plan') {
    return (
      <div className={TASK}>
        <ChangePlan
          subscription={subscription}
          onBack={() => close(null)}
          onDone={() => close('plan')}
        />
      </div>
    )
  }

  if (task === 'method') {
    return (
      <div className={TASK}>
        <ChangeMethod
          current={subscription.method}
          onBack={() => close(null)}
          onDone={() => close('method')}
        />
      </div>
    )
  }

  return (
    <PlanCard
      {...props}
      done={done}
      onOpen={open}
      onDone={setDone}
    />
  )
}
