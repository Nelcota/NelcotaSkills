import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { SectionHeading } from '#shared/ui'

import type { HighlightCard } from '../catalog.types'
import { HighlightArt } from './highlight-art'

type HighlightsProps = {
  cards: readonly HighlightCard[]
}

type CardProps = {
  card: HighlightCard
  /** Takes two rows of the grid. */
  isTall: boolean
}

/** With this many cards, a tall first one fills the grid without a gap. */
const FULL_GRID = 5

const Card = ({ card, isTall }: CardProps) => {
  return (
    <li className={isTall ? 'max-lg:h-105 md:max-lg:col-span-2 lg:row-span-2' : ''}>
      <Link
        to="/skills/$name"
        params={{ name: card.name }}
        className="group relative isolate flex size-full min-h-73 flex-col overflow-hidden rounded-card border border-border bg-bg p-6.5 lg:p-10"
      >
        <HighlightArt card={card} />

        <h3 className="max-w-62 text-body text-text">{card.text}</h3>

        <p className="mt-auto pt-6 text-stat text-primary">{card.value}</p>

        <p className="mt-3 text-label text-text-soft transition-colors group-hover:text-mint">
          {t('catalog.highlightSource', { name: card.name })}
        </p>
      </Link>
    </li>
  )
}

/** Real requests where something went unnoticed, each with the number that shows it. */
export const Highlights = ({ cards }: HighlightsProps) => {
  if (cards.length === 0) return null

  return (
    <section
      aria-labelledby="highlights-title"
      className="pt-section"
    >
      <SectionHeading
        id="highlights-title"
        title={t('catalog.highlightsTitle')}
        hint={t('catalog.highlightsHint')}
      />

      <ul className="tray mt-16 grid gap-2.5 md:grid-cols-2 lg:mt-section lg:auto-rows-79.5 lg:grid-cols-3 lg:gap-6">
        {cards.map((card, index) => (
          <Card
            key={card.name}
            card={card}
            isTall={index === 0 && cards.length === FULL_GRID}
          />
        ))}
      </ul>
    </section>
  )
}
