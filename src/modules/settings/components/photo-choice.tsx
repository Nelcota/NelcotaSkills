import type { ChangeEvent } from 'react'

import { type Account, backend, useAction } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, Icon } from '#shared/ui'

import type { usePhotoFile } from '../hooks/use-photo-file'
import { AvatarColors } from './avatar-colors'
import { OpenBlock } from './open-block'

const PROBLEMS = {
  type: 'settings.photoType',
  size: 'settings.photoSize',
  broken: 'settings.photoBroken',
} as const

type SendPhotoProps = {
  file: ReturnType<typeof usePhotoFile>
  hasPhoto: boolean
}

/** The browser's own way to choose a file, behind a button of the site. */
const SendPhoto = ({ file, hasPhoto }: SendPhotoProps) => {
  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const [chosen] = event.target.files ?? []

    // The same file may be chosen again after a mistake.
    event.target.value = ''

    await file.open(chosen)
  }

  return (
    <label
      htmlFor="photo-file"
      className="button button-small button-light has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-info"
    >
      <input
        id="photo-file"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-describedby="photo-rules"
        aria-invalid={file.problem !== null}
        onChange={(event) => void choose(event)}
        className="sr-only"
      />

      <Icon
        name="camera"
        className="size-5"
      />

      {t(hasPhoto ? 'settings.photoChange' : 'settings.photoSend')}
    </label>
  )
}

type PhotoChoiceProps = {
  account: Account
  file: ReturnType<typeof usePhotoFile>
}

/** Sending a photo, taking it away, or choosing the color of the letters. */
export const PhotoChoice = ({ account, file }: PhotoChoiceProps) => {
  const { isBusy, error, run } = useAction()

  const hasPhoto = (account.photo ?? null) !== null

  return (
    <OpenBlock label={t('settings.photo')}>
      <div className="grid gap-x-9 gap-y-6 md:grid-cols-2">
        <div>
          <div className="flex flex-wrap gap-3">
            <SendPhoto
              file={file}
              hasPhoto={hasPhoto}
            />

            {hasPhoto && (
              <BusyButton
                type="button"
                isBusy={isBusy}
                busyLabel={t('settings.photoRemoving')}
                onClick={() => void run(() => backend.account.savePhoto(null))}
                className="button button-small button-danger"
              >
                {t('settings.photoRemove')}
              </BusyButton>
            )}
          </div>

          <p
            id="photo-rules"
            className="mt-3 text-note text-pretty text-muted"
          >
            {t('settings.photoRules')}
          </p>

          {file.problem !== null && (
            <p
              role="alert"
              className="mt-2 text-note text-error"
            >
              {t(PROBLEMS[file.problem])}
            </p>
          )}

          <FailureNotice
            error={error}
            title={t('settings.failed')}
            reassurance={t('settings.photoSafe')}
          />
        </div>

        {!hasPhoto && <AvatarColors name={account.name ?? account.email} />}
      </div>
    </OpenBlock>
  )
}
