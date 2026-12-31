import { backend, useAction } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, Icon } from '#shared/ui'

import { usePhotoFrame } from '../hooks/use-photo-frame'
import { MAX_ZOOM, ZOOM_STEP } from '../photo.service'
import { OpenBlock } from './open-block'

type ZoomProps = {
  zoom: number
  onZoom: (step: number) => void
}

const ZOOM_BUTTON =
  'grid size-11 place-items-center rounded-pill bg-lift hover:bg-lift-chosen aria-disabled:text-field-edge aria-disabled:hover:bg-lift'

const Zoom = ({ zoom, onZoom }: ZoomProps) => {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-label={t('settings.zoomOut')}
        aria-disabled={zoom <= 1}
        onClick={() => onZoom(-ZOOM_STEP)}
        className={ZOOM_BUTTON}
      >
        <Icon
          name="minus"
          className="size-5"
        />
      </button>

      <output
        aria-label={t('settings.zoom')}
        className="w-14 text-center tabular-nums"
      >
        {t('settings.zoomValue', { value: Math.round(zoom * 100) })}
      </output>

      <button
        type="button"
        aria-label={t('settings.zoomIn')}
        aria-disabled={zoom >= MAX_ZOOM}
        onClick={() => onZoom(ZOOM_STEP)}
        className={ZOOM_BUTTON}
      >
        <Icon
          name="plus"
          className="size-5"
        />
      </button>
    </div>
  )
}

type SaveCropProps = {
  /** The photo as it is in the circle. */
  read: () => string
  onClose: () => void
}

const SaveCrop = ({ read, onClose }: SaveCropProps) => {
  const { isBusy, error, run } = useAction()

  const save = async () => {
    const outcome = await run(() => backend.account.savePhoto(read()))

    if (outcome.ok) onClose()
  }

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <BusyButton
          type="button"
          isBusy={isBusy}
          busyLabel={t('settings.saving')}
          onClick={() => void save()}
          className="button button-small button-light"
        >
          {t('settings.photoSave')}
        </BusyButton>

        <button
          type="button"
          onClick={onClose}
          className="button button-small button-outline"
        >
          {t('ui.cancel')}
        </button>
      </div>

      <FailureNotice
        error={error}
        title={t('settings.failed')}
        reassurance={t('settings.photoSafe')}
      />
    </div>
  )
}

type PhotoCropProps = {
  picture: ImageBitmap
  onClose: () => void
}

/** Choosing what of the picture appears: by the mouse, the finger or the keyboard. */
export const PhotoCrop = ({ picture, onClose }: PhotoCropProps) => {
  const { canvas, small, frame, zoomBy, read, handlers } = usePhotoFrame(picture)

  return (
    <OpenBlock label={t('settings.photoFrame')}>
      <div className="flex flex-wrap items-center gap-x-9 gap-y-6">
        <button
          type="button"
          aria-label={t('settings.photoMove')}
          className="cursor-grab touch-none rounded-pill active:cursor-grabbing max-md:mx-auto"
          {...handlers}
        >
          <canvas
            ref={canvas}
            width={448}
            height={448}
            className="size-56 rounded-pill"
          />
        </button>

        <div className="grid max-w-form flex-1 basis-64 gap-5">
          <div>
            <h3 className="text-subheading">{t('settings.photoFrame')}</h3>

            <p className="mt-1 text-pretty text-muted">{t('settings.photoFrameText')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
            <Zoom
              zoom={frame.zoom}
              onZoom={zoomBy}
            />

            <p className="flex items-center gap-3 text-note text-muted">
              <canvas
                ref={small}
                width={108}
                height={108}
                aria-hidden="true"
                className="size-9 rounded-pill"
              />

              {t('settings.photoSmall')}
            </p>
          </div>

          <SaveCrop
            read={read}
            onClose={onClose}
          />
        </div>
      </div>
    </OpenBlock>
  )
}
