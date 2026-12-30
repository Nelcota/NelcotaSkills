import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, CodeField, QrCode } from '#shared/ui'

import type { TwoSteps } from '../hooks/use-two-steps'
import { AppKey } from './app-key'
import { OpenBlock } from './open-block'

const readKey = (address: string) => new URL(address).searchParams.get('secret') ?? ''

type TwoStepsSetupProps = {
  steps: TwoSteps
  /** What the authenticator app reads by the camera. The key inside it can also be typed. */
  address: string
}

/** Giving the key to the app and typing the code it answers. */
export const TwoStepsSetup = ({ steps, address }: TwoStepsSetupProps) => {
  return (
    <OpenBlock label={t('settings.twoSteps')}>
      <form
        noValidate
        onSubmit={(event) => void steps.confirm(event)}
        className="grid items-start gap-6 md:grid-cols-[11rem_1fr] md:gap-8"
      >
        <div className="max-md:mx-auto max-md:w-44">
          <QrCode
            code={address}
            label={t('settings.twoStepsImage')}
          />
        </div>

        <div className="grid gap-5">
          <p className="text-pretty">{t('settings.twoStepsHow')}</p>

          <AppKey value={readKey(address)} />

          <CodeField
            id="two-steps-code"
            label={t('settings.twoStepsCode')}
            value={steps.code}
            onChange={steps.change}
            error={steps.problem}
            isSmall
          />

          <BusyButton
            isBusy={steps.isBusy}
            busyLabel={t('settings.confirming')}
            className="button button-small justify-self-start button-light"
          >
            {t('settings.confirm')}
          </BusyButton>

          <FailureNotice
            error={steps.error}
            title={t('settings.failed')}
            reassurance={t('settings.mailSafe')}
          />
        </div>
      </form>
    </OpenBlock>
  )
}
