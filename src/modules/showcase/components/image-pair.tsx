import { useId, useState } from 'react'

import { t } from '#shared/i18n'
import { dialogCommand, Icon } from '#shared/ui'

import { isTall } from '../showcase.service'
import type { ViewerImage, ViewerSide } from '../showcase.types'
import { CompareSlider } from './compare-slider'
import { ImageTile } from './image-tile'
import { ImageViewer } from './image-viewer'

type ImagePairProps = {
  title: string
  before: ViewerImage
  after: ViewerImage
}

type TilesProps = Pick<ImagePairProps, 'before' | 'after'> & {
  viewerId: string
  /** Shows a side in the viewer before it opens. */
  onOpen: (side: ViewerSide) => void
}

/** Two phone screens side by side, or two pictures whose size is not known. */
const Tiles = ({ before, after, viewerId, onOpen }: TilesProps) => {
  const isPhone = isTall(before.size)
  const columns = isPhone ? 'mx-auto w-full max-w-4xl grid-cols-2' : 'xl:grid-cols-2'

  return (
    <div className={`grid animate-swap gap-2 sm:gap-4 ${columns}`}>
      <ImageTile
        {...before}
        isAfter={false}
        viewerId={viewerId}
        onOpen={() => onOpen('before')}
      />

      <ImageTile
        {...after}
        isAfter
        viewerId={viewerId}
        onOpen={() => onOpen('after')}
      />
    </div>
  )
}

/**
 * Wide screenshots under one slider, phone screens side by side. Either way both open large in the
 * viewer, which is in the page from the start, closed, so the browser's command buttons can open it
 * and closing can play out.
 */
export const ImagePair = ({ title, before, after }: ImagePairProps) => {
  const [side, setSide] = useState<ViewerSide>('after')
  const viewerId = useId()

  const size = before.size
  const hasSlider = size !== null && after.size !== null && !isTall(size)

  return (
    <>
      {!hasSlider && (
        <Tiles
          before={before}
          after={after}
          viewerId={viewerId}
          onOpen={setSide}
        />
      )}

      {hasSlider && (
        <CompareSlider
          before={before}
          after={after}
          size={size}
        />
      )}

      {hasSlider && (
        <button
          type="button"
          {...dialogCommand(viewerId, 'show-modal')}
          className="mx-auto button button-small press button-quiet"
        >
          <Icon
            name="zoom"
            className="size-4"
          />

          {t('showcase.zoom')}
        </button>
      )}

      <ImageViewer
        id={viewerId}
        title={title}
        side={side}
        before={before}
        after={after}
        onSide={setSide}
      />
    </>
  )
}
