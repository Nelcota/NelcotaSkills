import { t } from '#shared/i18n'
import { dialogCommand, Icon } from '#shared/ui'

import { isTall } from '../showcase.service'
import type { ViewerImage } from '../showcase.types'
import { AnswerCard } from './answer-card'
import { TALL_SIZES, TILE_SIZES } from './media-sizes'

type ImageTileProps = ViewerImage & {
  isAfter: boolean
  /** The id of the image viewer's dialog, which this tile opens. */
  viewerId: string
  /** Shows this tile's side in the viewer before it opens. */
  onOpen: () => void
}

const tileSizes = (size: ViewerImage['size']) => (isTall(size) ? TALL_SIZES : TILE_SIZES)

/** One answer as a screenshot. A click opens it large on this page. */
export const ImageTile = (props: ImageTileProps) => {
  const { src, srcSet, alt, size, isAfter, viewerId, onOpen } = props

  return (
    <AnswerCard isAfter={isAfter}>
      <button
        type="button"
        {...dialogCommand(viewerId, 'show-modal', onOpen)}
        aria-label={t('showcase.zoomImage', { label: alt })}
        className="group relative block cursor-zoom-in overflow-hidden rounded-field"
      >
        <img
          src={src}
          srcSet={srcSet ?? undefined}
          sizes={srcSet === null ? undefined : tileSizes(size)}
          alt={alt}
          width={size?.width}
          height={size?.height}
          decoding="async"
          className="block w-full bg-card"
        />

        <span className="absolute right-3 bottom-3 grid size-9 place-items-center rounded-pill border border-border-strong bg-raised text-text transition-opacity pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-visible:opacity-100">
          <Icon
            name="zoom"
            className="size-4"
          />
        </span>
      </button>
    </AnswerCard>
  )
}
