import { t } from '#shared/i18n'
import { dialogCommand, Icon } from '#shared/ui'

import { useViewerKeys } from '../hooks/use-viewer-keys'
import type { ViewerImage, ViewerSide } from '../showcase.types'
import { VIEWER_SIZES } from './media-sizes'
import { SideSwitch } from './side-switch'

type ImageViewerProps = {
  /** The dialog's id, which the image tiles open it by. */
  id: string
  title: string
  side: ViewerSide
  before: ViewerImage
  after: ViewerImage
  onSide: (side: ViewerSide) => void
}

const CloseButton = ({ id }: Pick<ImageViewerProps, 'id'>) => {
  return (
    <button
      type="button"
      {...dialogCommand(id, 'close')}
      aria-label={t('showcase.close')}
      className="grid size-11 press place-items-center rounded-pill border border-border-strong bg-raised text-text hover:bg-border-strong"
    >
      <Icon
        name="close"
        className="size-4"
      />
    </button>
  )
}

/**
 * Both screenshots in one large modal dialog on this page. The browser opens and closes it
 * (command buttons, Escape, a click on the backdrop); the switch or the arrow keys flip between
 * the two in place, so the difference shows without moving the eyes.
 */
export const ImageViewer = ({ id, title, side, before, after, onSide }: ImageViewerProps) => {
  const image = side === 'after' ? after : before

  const ref = useViewerKeys(onSide)

  return (
    <dialog
      ref={ref}
      id={id}
      aria-label={title}
      closedby="any"
      className="m-auto max-h-none max-w-none dialog-pop bg-transparent p-0 text-text backdrop:bg-scrim backdrop:backdrop-blur-sm"
    >
      <div className="flex w-[min(94vw,80rem)] flex-col gap-3 p-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SideSwitch
            label={t('showcase.viewerSides')}
            side={side}
            onSide={onSide}
          />

          <p className="text-note text-text-muted max-sm:hidden">{t('showcase.viewerHint')}</p>

          <CloseButton id={id} />
        </div>

        <img
          src={image.src}
          srcSet={image.srcSet ?? undefined}
          sizes={image.srcSet === null ? undefined : VIEWER_SIZES}
          alt={image.alt}
          width={image.size?.width}
          height={image.size?.height}
          decoding="async"
          className="max-h-[82dvh] w-full rounded-field object-contain"
        />
      </div>
    </dialog>
  )
}
