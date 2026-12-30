import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, CodeField, TextField } from '#shared/ui'

import { type SendCode, useSecondStep } from '../hooks/use-second-step'
import { StepHeading } from './step-heading'

type SecondStepProps = {
  onCode: SendCode
  onBack: () => void
}

const SecondField = ({ step }: { step: ReturnType<typeof useSecondStep> }) => {
  const { code, isRecovery, problem } = step

  if (isRecovery) {
    return (
      <TextField
        id="codigo-reserva"
        label={t('account.recoveryCode')}
        placeholder={t('account.recoveryExample')}
        autoComplete="off"
        value={code}
        onChange={step.change}
        error={problem}
      />
    )
  }

  return (
    <CodeField
      id="codigo-celular"
      label={t('account.code')}
      value={code}
      onChange={step.change}
      error={problem}
    />
  )
}

/** The second step of signing in, for who turned it on. A lost phone has its own way in. */
export const SecondStep = ({ onCode, onBack }: SecondStepProps) => {
  const step = useSecondStep(onCode)

  const { isRecovery, isBusy, error } = step

  return (
    <form
      noValidate
      onSubmit={(event) => void step.submit(event)}
      className="grid animate-enter gap-4.5"
    >
      <StepHeading title={t('account.secondHeading')}>
        {t(isRecovery ? 'account.recoveryText' : 'account.secondText')}
      </StepHeading>

      <SecondField step={step} />

      <BusyButton
        isBusy={isBusy}
        busyLabel={t('account.entering')}
        className="button w-full button-light"
      >
        {t('account.signIn')}
      </BusyButton>

      <FailureNotice
        error={error}
        title={t('account.signInUnavailable')}
      />

      <button
        type="button"
        onClick={step.swap}
        className="button w-full button-outline"
      >
        {t(isRecovery ? 'account.useApp' : 'account.useRecovery')}
      </button>

      <button
        type="button"
        onClick={onBack}
        className="min-h-11 text-muted hover:text-text"
      >
        {t('ui.back')}
      </button>
    </form>
  )
}
