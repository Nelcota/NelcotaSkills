import { t } from '#shared/i18n'

import type { ShowcaseView } from '../showcase.types'
import { ImagePair } from './image-pair'
import { SidePanel } from './side-panel'
import { VideoPair } from './video-pair'

type SideBySideProps = {
  showcase: ShowcaseView
  /** Whether recordings should be playing right now. */
  isPlaying: boolean
}

type TextPairProps = {
  showcase: ShowcaseView
}

const TextPair = ({ showcase }: TextPairProps) => {
  return (
    <div className="grid animate-swap gap-2 sm:gap-4 xl:grid-cols-2">
      <SidePanel
        side={showcase.before}
        isAfter={false}
      />

      <SidePanel
        side={showcase.after}
        isAfter
      />
    </div>
  )
}

/** Both answers to the same request: side by side on wide screens, stacked on narrow ones. */
export const SideBySide = ({ showcase, isPlaying }: SideBySideProps) => {
  const { before, after, title } = showcase

  if (before.kind === 'video' && after.kind === 'video') {
    return (
      <VideoPair
        title={title}
        before={{ src: before.src, size: before.size }}
        after={{ src: after.src, size: after.size }}
        isPlaying={isPlaying}
      />
    )
  }

  if (before.kind !== 'image' || after.kind !== 'image') return <TextPair showcase={showcase} />

  return (
    <ImagePair
      title={title}
      before={{ ...before, alt: t('showcase.beforeImage', { title }) }}
      after={{ ...after, alt: t('showcase.afterImage', { title }) }}
    />
  )
}
