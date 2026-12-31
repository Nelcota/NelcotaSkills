import { PLAN_PRICES, type Subscription } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'
import { CheckMark, FieldError, RichText } from '#shared/ui'

import { describePrice, otherPlan } from '../billing.service'
import { useChangePlan } from '../hooks/use-change-plan'
import { TaskButtons } from './task-buttons'
import { TaskTitle } from './task-title'

type AuthorizationProps = {
  label: string
  isChecked: boolean
  isMissing: boolean
  onChange: (isChecked: boolean) => void
}

/** The person says yes to the new charge before anything changes. */
const Authorization = ({ label, isChecked, isMissing, onChange }: AuthorizationProps) => {
  return (
    <div>
      <label
        htmlFor="authorize"
        className="flex gap-4 rounded-box border border-transparent well px-4.5 py-4 outline-info has-focus-visible:outline-3 has-aria-invalid:border-error"
      >
        <input
          id="authorize"
          type="checkbox"
          checked={isChecked}
          aria-invalid={isMissing}
          aria-describedby={isMissing ? 'authorize-error' : undefined}
          onChange={(event) => onChange(event.target.checked)}
          className="sr-only"
        />

        <CheckMark isChecked={isChecked} />
        <span>{label}</span>
      </label>

      {isMissing && (
        <FieldError
          id="authorize-error"
          problem={t('billing.authorizeMissing')}
          fix={t('billing.authorizeFix')}
        />
      )}
    </div>
  )
}

type ChangePlanProps = {
  subscription: Subscription
  onBack: () => void
  onDone: () => void
}

/** Moves to the other plan on the next charge, once the person authorizes its price. */
export const ChangePlan = ({ subscription, onBack, onDone }: ChangePlanProps) => {
  const form = useChangePlan(otherPlan(subscription.plan), onDone)

  const { plan, error } = form
  const price = describePrice(PLAN_PRICES[plan], plan)
  const isYearly = plan === 'yearly'

  return (
    <form
      noValidate
      onSubmit={(event) => void form.submit(event)}
      className="grid animate-enter gap-4.5 p-6"
    >
      <TaskTitle>
        {t(isYearly ? 'billing.changeToYearly' : 'billing.changeToMonthly')}
      </TaskTitle>

      <p className="text-muted">
        <RichText
          message="billing.changeText"
          parts={{
            price: <b className="font-semibold text-text">{price}</b>,
            day: (
              <b className="font-semibold text-text">{formatDay(subscription.nextChargeOn)}</b>
            ),
          }}
        />
      </p>

      <Authorization
        label={t(isYearly ? 'billing.authorizeYearly' : 'billing.authorizeMonthly', { price })}
        isChecked={form.isAuthorized}
        isMissing={form.isMissing}
        onChange={form.authorize}
      />

      <FailureNotice
        error={error}
        title={t('billing.failedTitle')}
        reassurance={t('billing.nothingChanged')}
      />

      <TaskButtons
        back={{ label: t('billing.back'), onBack }}
        isBusy={form.isBusy}
        busyLabel={t('billing.saving')}
      >
        {t(error === null ? 'billing.confirmChange' : 'ui.retry')}
      </TaskButtons>
    </form>
  )
}
