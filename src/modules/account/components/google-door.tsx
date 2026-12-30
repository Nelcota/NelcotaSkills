import { backend, useAction } from '#shared/backend'
import { FailureNotice, focusTitle } from '#shared/form'
import { t } from '#shared/i18n'
import { BrandLogo, BusyButton, Notice } from '#shared/ui'

type GoogleDoorProps = {
  onStart?: () => void
}

/** The other way in, under a line that says "ou". */
export const GoogleDoor = ({ onStart }: GoogleDoorProps) => {
  const { isBusy, error, run } = useAction()

  const enter = async () => {
    onStart?.()

    const outcome = await run(backend.account.signInWithGoogle)

    if (outcome.ok) focusTitle()
  }

  return (
    <>
      <div className="flex items-center gap-3 text-muted before:h-px before:flex-1 before:bg-edge after:h-px after:flex-1 after:bg-edge">
        {t('account.or')}
      </div>

      <BusyButton
        type="button"
        isBusy={isBusy}
        busyLabel={t('account.googleBusy')}
        onClick={() => void enter()}
        className="button w-full button-soft"
      >
        <BrandLogo
          logo="/brands/google.svg"
          className="size-5"
        />

        {t('account.google')}
      </BusyButton>

      {error === 'unavailable' && (
        <Notice title={t('account.googleUnavailable')}>
          {t('account.googleUnavailableHint')}
        </Notice>
      )}

      {error === 'offline' && <FailureNotice error={error} />}
    </>
  )
}
