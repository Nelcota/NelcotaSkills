import { t } from '#shared/i18n'

import type { ViewerImage } from '../showcase.types'
import { PHONE_STAGE_SIZES } from './media-sizes'

type PhonePairProps = {
  before: ViewerImage
  after: ViewerImage
}

type ScreenProps = {
  image: ViewerImage
  isAfter: boolean
}

const Screen = ({ image, isAfter }: ScreenProps) => {
  return (
    <figure
      className={`relative aspect-40/43 overflow-hidden rounded-field border ${isAfter ? 'border-mint-edge' : 'border-border-strong'}`}
    >
      <img
        src={image.src}
        srcSet={image.srcSet ?? undefined}
        sizes={PHONE_STAGE_SIZES}
        alt={image.alt}
        width={image.size?.width}
        height={image.size?.height}
        decoding="async"
        className="size-full object-cover object-top"
      />

      <figcaption
        className={`absolute bottom-3 left-3 flex h-8 items-center rounded-pill px-3.5 text-note font-medium sm:bottom-4.5 sm:left-4.5 sm:h-8.5 ${isAfter ? 'bg-mint text-on-mint' : 'bg-bg text-text-soft'}`}
      >
        {t(isAfter ? 'showcase.with' : 'showcase.without')}
      </figcaption>
    </figure>
  )
}

/** The top of two phone screens, without and with the skill, side by side at any width. */
export const PhonePair = ({ before, after }: PhonePairProps) => {
  return (
    <div className="grid animate-swap grid-cols-2 gap-2 lg:gap-3">
      <Screen
        image={before}
        isAfter={false}
      />

      <Screen
        image={after}
        isAfter
      />
    </div>
  )
}
