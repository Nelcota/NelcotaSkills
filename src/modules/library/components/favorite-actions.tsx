import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

const BUTTON = 'button button-small button-outline'

type FavoriteActionsProps = {
  name: string
  onRemove: () => void
}

/** What else can be done with a favorite: read all about it, or take it out. */
export const FavoriteActions = ({ name, onRemove }: FavoriteActionsProps) => {
  return (
    <div className="flex flex-wrap gap-2 px-6 pt-4">
      <Link
        to="/minhas-skills"
        search={{ skill: name }}
        className={BUTTON}
      >
        {t('library.open')}
      </Link>

      <button
        type="button"
        onClick={onRemove}
        className={BUTTON}
      >
        <Icon
          name="star"
          className="size-5 fill-current"
        />

        {t('library.unfavorite')}
      </button>
    </div>
  )
}

type RemovedNoteProps = {
  title: string
  onUndo: () => void
}

/** Says what left the list, with the way to take it back. */
export const RemovedNote = ({ title, onUndo }: RemovedNoteProps) => {
  return (
    <div className="tile col-span-full flex flex-wrap items-center justify-between gap-3 py-3.5 pr-3.5 pl-6">
      <output>{t('library.unfavorited', { title })}</output>

      <button
        type="button"
        onClick={onUndo}
        className={BUTTON}
      >
        {t('library.undo')}
      </button>
    </div>
  )
}
