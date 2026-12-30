import { Link } from '@tanstack/react-router'

import {
  backend,
  PLAN_PRICES,
  type Subscription,
  useAction,
  YEARLY_SAVINGS,
} from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { formatDay, formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import { BusyButton, Icon } from '#shared/ui'

import type { PlanDone, PlanState } from '../billing.types'
import { PlanTiles } from './plan-tiles'

type PlanActionsProps = {
  today: string
  subscription: Subscription
  state: PlanState
  onChangePlan: () => void
  onChangeMethod: () => void
  /** Null when what was done speaks for itself. */
  onDone: (done: PlanDone | null) => void
}

const hintOf = ({ plan, nextPlan, nextChargeOn }: Subscription, state: PlanState) => {
  if (state === 'past-due') return t('billing.hintPastDue')

  if (state === 'canceled') return t('billing.hintCanceled')

  if (state !== 'active') return t('billing.hintEnded')

  if (nextPlan !== null) {
    const key = nextPlan === 'yearly' ? 'billing.hintToYearly' : 'billing.hintToMonthly'

    return t(key, { day: formatDay(nextChargeOn) })
  }

  if (plan === 'yearly') {
    return t('billing.hintYearly', { amount: formatMoney(PLAN_PRICES.monthly) })
  }

  return t('billing.hintMonthly', { amount: formatMoney(YEARLY_SAVINGS) })
}

const SMALL = 'button button-small whitespace-nowrap max-md:w-full'

type ChangePlanButtonProps = Pick<
  PlanActionsProps,
  'onChangePlan' | 'onDone' | 'subscription'
> & {
  action: ReturnType<typeof useAction<never>>
}

/** Changes the plan, or takes back a change that did not start yet. */
const ChangePlanButton = ({
  subscription,
  onChangePlan,
  onDone,
  action,
}: ChangePlanButtonProps) => {
  const { plan, nextPlan } = subscription
  const isScheduled = nextPlan !== null
  const isBest = plan === 'monthly' && !isScheduled
  const label = plan === 'yearly' ? 'billing.toMonthly' : 'billing.toYearly'

  const undo = async () => {
    const outcome = await action.run(backend.billing.keepPlan)

    if (outcome.ok) onDone(null)
  }

  return (
    <BusyButton
      type="button"
      isBusy={action.isBusy}
      busyLabel={t('billing.undoing')}
      onClick={isScheduled ? () => void undo() : onChangePlan}
      className={`${SMALL} ${isBest ? 'button-light' : 'button-outline'}`}
    >
      <Icon
        name="swap"
        className="size-5"
      />

      {t(isScheduled ? 'billing.undo' : label)}
    </BusyButton>
  )
}

const RenewButton = ({ onDone, action }: Pick<ChangePlanButtonProps, 'action' | 'onDone'>) => {
  const renew = async () => {
    const outcome = await action.run(backend.billing.renewAgain)

    if (outcome.ok) onDone('renewed')
  }

  return (
    <BusyButton
      type="button"
      isBusy={action.isBusy}
      busyLabel={t('billing.renewing')}
      onClick={() => void renew()}
      className={`${SMALL} button-light`}
    >
      <Icon
        name="refresh"
        className="size-5"
      />

      {t('billing.renew')}
    </BusyButton>
  )
}

const SubscribeAgain = () => {
  return (
    <Link
      to="/assinar"
      className={`${SMALL} button-buy`}
    >
      {t('billing.subscribeAgain')}
    </Link>
  )
}

type MethodButtonProps = Pick<PlanActionsProps, 'onChangeMethod' | 'state'>

const MethodButton = ({ onChangeMethod, state }: MethodButtonProps) => {
  return (
    <button
      type="button"
      onClick={onChangeMethod}
      className={`${SMALL} ${state === 'past-due' ? 'button-light' : 'button-outline'}`}
    >
      <Icon
        name="card"
        className="size-5"
      />

      {t('billing.changePayment')}
    </button>
  )
}

type PlanButtonProps = PlanActionsProps & Pick<ChangePlanButtonProps, 'action'>

/** The one thing to do about the plan in the state it is in. */
const PlanButton = (props: PlanButtonProps) => {
  const { state } = props

  if (state === 'active') return <ChangePlanButton {...props} />

  if (state === 'canceled') return <RenewButton {...props} />

  if (state === 'ended' || state === 'refunded') return <SubscribeAgain />

  return null
}

/** The plan at a glance, with each button beside what it changes. */
export const PlanActions = (props: PlanActionsProps) => {
  const { subscription, state, today } = props

  const action = useAction()

  const isRunning = state === 'active' || state === 'past-due'

  return (
    <>
      <PlanTiles
        subscription={subscription}
        state={state}
        today={today}
        hint={hintOf(subscription, state)}
        planAction={
          <PlanButton
            {...props}
            action={action}
          />
        }
        methodAction={isRunning ? <MethodButton {...props} /> : undefined}
      />

      {action.error !== null && (
        <div className="px-gutter pb-3 lg:px-7">
          <FailureNotice
            error={action.error}
            title={t('billing.failedTitle')}
            reassurance={t('billing.nothingChanged')}
          />
        </div>
      )}
    </>
  )
}
