import { type CSSProperties, useState } from 'react'

import type { MediaSize } from '#contract'
import { t } from '#shared/i18n'

import type { ViewerImage } from '../showcase.types'
import { COMPARE_SIZES } from './media-sizes'

type CompareSliderProps = {
  before: ViewerImage
  after: ViewerImage
  size: MediaSize
  /** Fills its box and shows only the top of the pictures, for a stage of fixed proportions. */
  isCropped?: boolean
}

const LABEL =
  'absolute bottom-3 flex h-8 items-center rounded-pill px-3.5 text-note font-medium sm:bottom-4.5 sm:h-8.5'

/** As wide as the tray, unless that would make it taller than most of the screen. */
const frameOf = ({ width, height }: MediaSize): CSSProperties => ({
  aspectRatio: `${width} / ${height}`,
  width: `min(100%, max(20rem, 82dvh * ${width / height}))`,
})

type PictureProps = {
  image: ViewerImage
  style?: CSSProperties
}

const Picture = ({ image, style }: PictureProps) => {
  return (
    <img
      src={image.src}
      srcSet={image.srcSet ?? undefined}
      sizes={image.srcSet === null ? undefined : COMPARE_SIZES}
      alt={image.alt}
      width={image.size?.width}
      height={image.size?.height}
      decoding="async"
      style={style}
      className="absolute inset-0 size-full object-cover object-top"
    />
  )
}

/**
 * Both screenshots on top of each other, with a line to drag between them. The line is a native
 * range stretched over the picture, so mouse, touch and the arrow keys all move it.
 */
export const CompareSlider = ({
  before,
  after,
  size,
  isCropped = false,
}: CompareSliderProps) => {
  const [position, setPosition] = useState(50)

  return (
    <div
      style={isCropped ? undefined : frameOf(size)}
      className={`relative isolate mx-auto animate-swap overflow-hidden rounded-field border border-border-strong ${isCropped ? 'aspect-20/17 w-full lg:aspect-80/43' : ''}`}
    >
      <Picture image={after} />

      <Picture
        image={before}
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      />

      <span className={`${LABEL} left-3 bg-bg text-text-soft sm:left-4.5`}>
        {t('showcase.without')}
      </span>

      <span className={`${LABEL} right-3 bg-mint text-on-mint sm:right-4.5`}>
        {t('showcase.with')}
      </span>

      <input
        type="range"
        min={0}
        max={100}
        value={position}
        onChange={(event) => setPosition(event.target.valueAsNumber)}
        aria-label={t('showcase.compareLabel')}
        className="peer absolute inset-0 z-1 m-0 size-full cursor-ew-resize touch-pan-y opacity-0"
      />

      <span
        aria-hidden="true"
        style={{ left: `${position}%` }}
        className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-mint outline-primary peer-focus-visible:outline-3"
      >
        <span className="absolute top-1/2 left-1/2 flex size-12 -translate-1/2 items-center justify-center gap-2 rounded-pill bg-mint before:size-2 before:-rotate-45 before:border-t-2 before:border-l-2 before:border-on-mint after:size-2 after:rotate-45 after:border-t-2 after:border-r-2 after:border-on-mint" />
      </span>
    </div>
  )
}
