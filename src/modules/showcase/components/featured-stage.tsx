import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'

import { isTall } from '../showcase.service'
import type { FeaturedShowcase, ShowcaseView } from '../showcase.types'
import { CompareSlider } from './compare-slider'
import { PhonePair } from './phone-pair'

type FeaturedStageProps = {
  example: FeaturedShowcase
}

type ResultsProps = {
  showcase: ShowcaseView
}

/** Wide pictures under the slider, phone screens side by side. */
const Results = ({ showcase }: ResultsProps) => {
  const { title, before, after } = showcase

  if (before.kind !== 'image' || after.kind !== 'image') return null

  const pair = {
    before: { ...before, alt: t('showcase.beforeImage', { title }) },
    after: { ...after, alt: t('showcase.afterImage', { title }) },
  }

  if (before.size === null || isTall(before.size)) return <PhonePair {...pair} />

  return (
    <CompareSlider
      {...pair}
      size={before.size}
      isCropped
    />
  )
}

/** Both results to compare, and under them the request, what to look at and the way to the skill. */
export const FeaturedStage = ({ example }: FeaturedStageProps) => {
  const { name, showcase } = example

  return (
    <div className="grid gap-5 p-2.5 pb-5.5 lg:gap-7 lg:p-8">
      <Results showcase={showcase} />

      <div className="grid items-center gap-x-12 gap-y-5 px-1.5 lg:px-3 xl:min-h-41 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_auto]">
        <figure className="rounded-window rounded-bl-row bg-raised px-5.5 py-5">
          <figcaption className="mb-2 text-note text-text-muted">
            {t('showcase.youAsked')}
          </figcaption>

          <blockquote className="line-clamp-6 text-body text-pretty text-text-soft xl:line-clamp-4">
            {showcase.prompt}
          </blockquote>
        </figure>

        <div>
          <h3 className="text-headline text-text">{showcase.title}</h3>

          {showcase.caption !== null && (
            <p className="text-body text-pretty text-text-muted">{showcase.caption}</p>
          )}
        </div>

        <Link
          to="/skills/$name"
          params={{ name }}
          className="button press justify-self-start button-quiet"
        >
          {t('catalog.openPage')}
        </Link>
      </div>
    </div>
  )
}
