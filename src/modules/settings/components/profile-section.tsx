import { useState } from 'react'

import type { Session } from '#shared/backend'
import { monthOf, nameMonth } from '#shared/calendar'
import { t } from '#shared/i18n'
import { AccountAvatar } from '#shared/layout'
import { Icon } from '#shared/ui'

import { usePhotoFile } from '../hooks/use-photo-file'
import { NameEditor } from './name-editor'
import { PhotoChoice } from './photo-choice'
import { PhotoCrop } from './photo-crop'

const PHOTO_ID = 'edit-photo'

type PhotoButtonProps = Pick<Session, 'account'> & {
  isOpen: boolean
  onToggle: () => void
}

/** The photo is its own button: what everybody presses first to change it. */
const PhotoButton = ({ account, isOpen, onToggle }: PhotoButtonProps) => {
  return (
    <button
      id={PHOTO_ID}
      type="button"
      aria-expanded={isOpen}
      aria-label={t('settings.photo')}
      onClick={onToggle}
      className="group relative shrink-0 rounded-pill max-md:self-start"
    >
      <AccountAvatar
        account={account}
        className="size-24 text-heading lg:size-28"
      />

      <span className="absolute -right-0.5 -bottom-0.5 grid size-10 place-items-center rounded-pill bg-light text-ink transition-colors group-hover:bg-light-hover">
        <Icon
          name={isOpen ? 'close' : 'camera'}
          className="size-5"
        />
      </span>
    </button>
  )
}

/** Since when the person is a customer, in the words of a month. */
const Since = ({ subscription }: Pick<Session, 'subscription'>) => {
  if (subscription === null) return null

  const month = nameMonth(monthOf(subscription.startedOn)).toLowerCase()

  return <p className="mt-0.5 text-note text-muted">{t('settings.since', { month })}</p>
}

type ProfileSectionProps = {
  session: Session
}

/** Who the person is here: the photo, or the letters in the color they like, and the name. */
export const ProfileSection = ({ session }: ProfileSectionProps) => {
  const { account, subscription } = session

  const file = usePhotoFile()
  const [isOpen, setIsOpen] = useState(false)

  const close = () => {
    file.close()
    setIsOpen(false)
    document.getElementById(PHOTO_ID)?.focus()
  }

  return (
    <section
      aria-label={t('settings.profile')}
      className="tile p-6 tile-warm lg:p-9 xl:col-span-3"
    >
      <div className="flex gap-x-7 gap-y-5 max-md:flex-col md:items-center">
        <PhotoButton
          account={account}
          isOpen={isOpen}
          onToggle={() => (isOpen ? close() : setIsOpen(true))}
        />

        <div className="min-w-0 flex-1">
          <NameEditor name={account.name} />

          <p className="mt-1.5 wrap-anywhere text-info">{account.email}</p>

          <Since subscription={subscription} />
        </div>
      </div>

      {isOpen && file.picture === null && (
        <PhotoChoice
          account={account}
          file={file}
        />
      )}

      {isOpen && file.picture !== null && (
        <PhotoCrop
          picture={file.picture}
          onClose={close}
        />
      )}
    </section>
  )
}
