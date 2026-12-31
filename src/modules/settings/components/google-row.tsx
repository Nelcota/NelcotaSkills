import { useState } from 'react'

import { type Account, backend } from '#shared/backend'
import { t } from '#shared/i18n'

import { IdentityCheck } from './identity-check'
import { SettingRow } from './setting-row'

const BUTTON_ID = 'google-button'

type GoogleRowProps = {
  account: Account
}

type GoogleButtonProps = {
  isOpen: boolean
  isConnected: boolean
  onToggle: () => void
}

const GoogleButton = ({ isOpen, isConnected, onToggle }: GoogleButtonProps) => {
  return (
    <button
      id={BUTTON_ID}
      type="button"
      aria-expanded={isOpen}
      onClick={onToggle}
      className="button button-small button-outline"
    >
      {!isOpen && (
        <img
          src="/brands/google.svg"
          alt=""
          width={20}
          height={20}
        />
      )}

      {isOpen && t('ui.cancel')}
      {!isOpen && t(isConnected ? 'settings.googleLeave' : 'settings.googleConnect')}
    </button>
  )
}

/** Signing in with Google, on or off. It only leaves when there is a password to get in with. */
export const GoogleRow = ({ account }: GoogleRowProps) => {
  const { hasPassword } = account
  const isConnected = account.hasGoogle ?? !hasPassword

  const [isOpen, setIsOpen] = useState(false)

  const prove = async (password: string) => {
    const { connectGoogle, disconnectGoogle } = backend.account
    const outcome = await (isConnected ? disconnectGoogle(password) : connectGoogle(password))

    if (outcome.ok) {
      setIsOpen(false)
      document.getElementById(BUTTON_ID)?.focus()
    }

    return outcome
  }

  return (
    <div>
      <SettingRow
        label={t('settings.google')}
        value={t(isConnected ? 'settings.googleOn' : 'settings.googleOff')}
        isGood={isConnected}
      >
        {hasPassword && (
          <GoogleButton
            isOpen={isOpen}
            isConnected={isConnected}
            onToggle={() => setIsOpen(!isOpen)}
          />
        )}
      </SettingRow>

      {!hasPassword && <p className="mt-1 text-note text-muted">{t('settings.googleOnly')}</p>}

      {isOpen && (
        <IdentityCheck
          reason={t(isConnected ? 'settings.proveGoogleOff' : 'settings.proveGoogleOn')}
          onProve={prove}
        />
      )}
    </div>
  )
}
