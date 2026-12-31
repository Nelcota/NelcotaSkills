import { backend } from '#shared/backend'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

type FavoriteButtonProps = {
  name: string
  isFavorite: boolean
}

/** Keeps the skill in "Favoritas", or takes it out. */
export const FavoriteButton = ({ name, isFavorite }: FavoriteButtonProps) => {
  return (
    <button
      type="button"
      aria-pressed={isFavorite}
      onClick={() => void backend.library.setFavorite(name, !isFavorite)}
      className="button button-small button-outline"
    >
      <Icon
        name="star"
        className={`size-5 ${isFavorite ? 'fill-current text-accent' : ''}`}
      />

      {t(isFavorite ? 'library.favorited' : 'library.favorite')}
    </button>
  )
}
