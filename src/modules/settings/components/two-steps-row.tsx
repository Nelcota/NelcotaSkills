import type { Account } from '#shared/backend'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { TWO_STEPS_ID, type TwoSteps, useTwoSteps } from '../hooks/use-two-steps'
import { IdentityCheck } from './identity-check'
import { RecoveryCodes } from './recovery-codes'
import { SettingRow } from './setting-row'
import { TwoStepsSetup } from './two-steps-setup'

type TwoStepsRowProps = {
  account: Account
}

type ButtonsProps = {
  steps: TwoSteps
  isOn: boolean
}

const BUTTON = 'button button-small button-outline'

const REASONS = {
  on: 'settings.proveTwoStepsOn',
  off: 'settings.proveTwoStepsOff',
  renew: 'settings.proveRenew',
} as const

/** The same button opens and closes, so the focus always has where to be. */
const Buttons = ({ steps, isOn }: ButtonsProps) => {
  const { stage, go, close } = steps
  const isOpen = stage.name !== 'closed'

  const open = () => go({ name: 'identity', change: isOn ? 'off' : 'on' })

  return (
    <div className="flex flex-wrap gap-2">
      {isOn && !isOpen && (
        <button
          type="button"
          onClick={() => go({ name: 'identity', change: 'renew' })}
          className={BUTTON}
        >
          {t('settings.renew')}
        </button>
      )}

      <button
        id={TWO_STEPS_ID}
        type="button"
        aria-expanded={isOpen}
        onClick={isOpen ? close : open}
        className={BUTTON}
      >
        {!isOpen && (
          <Icon
            name="phone"
            className="size-5 max-sm:hidden"
          />
        )}

        {isOpen && t('ui.cancel')}
        {!isOpen && t(isOn ? 'settings.twoStepsStop' : 'settings.twoStepsStart')}
      </button>
    </div>
  )
}

/** What is open under the row. The key brings the focus to each new step. */
const Open = ({ steps }: Pick<ButtonsProps, 'steps'>) => {
  const { stage, prove, close } = steps

  if (stage.name === 'identity') {
    return (
      <IdentityCheck
        key={stage.change}
        reason={t(REASONS[stage.change])}
        onProve={prove}
      />
    )
  }

  if (stage.name === 'scan') {
    return (
      <TwoStepsSetup
        steps={steps}
        address={stage.address}
      />
    )
  }

  if (stage.name === 'codes') {
    return (
      <RecoveryCodes
        codes={stage.codes}
        onDone={close}
      />
    )
  }

  return null
}

/** A code from the phone besides the password, for who wants it. */
export const TwoStepsRow = ({ account }: TwoStepsRowProps) => {
  const steps = useTwoSteps()

  const isOn = account.hasTwoSteps ?? false

  return (
    <div>
      <SettingRow
        label={t('settings.twoSteps')}
        value={t(isOn ? 'settings.twoStepsOn' : 'settings.twoStepsOff')}
        isGood={isOn}
      >
        <Buttons
          steps={steps}
          isOn={isOn}
        />
      </SettingRow>

      <Open steps={steps} />
    </div>
  )
}
