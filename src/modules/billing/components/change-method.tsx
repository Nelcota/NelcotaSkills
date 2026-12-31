import type { PaymentMethod } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { useChangeMethod } from '../hooks/use-change-method'
import { CardFields } from './card-fields'
import { ChoiceList } from './choice-list'
import { TaskButtons } from './task-buttons'
import { TaskTitle } from './task-title'

const choicesOf = (current: PaymentMethod) => {
  const isPix = current.kind === 'pix'

  return [
    {
      value: 'pix' as const,
      title: t('billing.pix'),
      text: t(isPix ? 'billing.pixCurrent' : 'billing.pixOther'),
      icon: (
        <Icon
          name="qr"
          className="size-5 shrink-0 text-muted"
        />
      ),
    },
    {
      value: 'card' as const,
      title: t('billing.creditCard'),
      text: isPix
        ? t('billing.cardOther')
        : t('billing.cardCurrent', { digits: current.lastDigits }),
      icon: (
        <Icon
          name="card"
          className="size-5 shrink-0 text-muted"
        />
      ),
    },
  ]
}

const submitLabel = (kind: 'card' | 'pix', hasFailed: boolean) => {
  if (hasFailed) return t('ui.retry')

  return t(kind === 'card' ? 'billing.saveCard' : 'billing.usePix')
}

type ChangeMethodProps = {
  current: PaymentMethod
  onBack: () => void
  onDone: () => void
}

/** How the next charges are paid. */
export const ChangeMethod = ({ current, onBack, onDone }: ChangeMethodProps) => {
  const form = useChangeMethod(current, onDone)

  const isCard = form.kind === 'card'
  const hasFailed = form.error !== null && form.error !== 'refused'

  return (
    <form
      noValidate
      onSubmit={(event) => void form.submit(event)}
      className="grid animate-enter gap-4.5 p-6"
    >
      <TaskTitle>{t('billing.methodTitle')}</TaskTitle>

      <ChoiceList
        label={t('billing.method')}
        name="method"
        choices={choicesOf(current)}
        chosen={form.kind}
        onChoose={form.choose}
      />

      {isCard && (
        <CardFields
          card={form.card}
          problems={form.problems}
          onChange={form.change}
        />
      )}

      <p className="text-note text-muted">
        {t(isCard ? 'billing.cardWhen' : 'billing.pixWhen')}
      </p>

      <FailureNotice
        error={form.error}
        title={t('billing.failedTitle')}
        reassurance={t('billing.nothingChanged')}
      />

      <TaskButtons
        back={{ label: t('billing.back'), onBack }}
        isBusy={form.isBusy}
        busyLabel={t('billing.saving')}
      >
        {submitLabel(form.kind, hasFailed)}
      </TaskButtons>
    </form>
  )
}
