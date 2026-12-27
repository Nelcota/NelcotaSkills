import { Link } from '@tanstack/react-router'

import { type ImageView, PreviewMedia } from '#modules/showcase'
import { t } from '#shared/i18n'
import { READER_IMAGE } from '#shared/illustration'

import type { HighlightCard } from '../catalog.types'

type HighlightTileProps = {
  card: HighlightCard
  /** The skill's example without the skill, for the `photo` art. */
  picture: ImageView | null
}

const ZOOM =
  'transition-[scale] duration-500 ease-out-soft group-hover:scale-102 motion-reduce:transition-none'

type PhotoProps = {
  picture: ImageView | null
}

/** The real page where it went unnoticed, dark at the top and at the foot for the words. */
const Photo = ({ picture }: PhotoProps) => {
  if (picture === null) return null

  return (
    <>
      <span
        className={`absolute top-0 right-0 h-full w-[190%] origin-top-right md:w-[158%] ${ZOOM}`}
      >
        <PreviewMedia
          view={picture}
          alt=""
          isLarge
        />
      </span>

      <span className="absolute inset-0 bg-linear-to-t from-bg from-35% to-transparent to-75%" />

      <span className="absolute inset-0 bg-linear-to-b from-bg/90 to-transparent to-30%" />
    </>
  )
}

const Reader = () => {
  return (
    <>
      <img
        src={READER_IMAGE}
        alt=""
        loading="lazy"
        decoding="async"
        className={`absolute top-0 right-[-30%] size-full mask-l-from-45% mask-l-to-86% object-cover object-[40%_0%] ${ZOOM}`}
      />

      <span className="absolute inset-0 bg-linear-to-t from-bg/85 to-transparent to-48%" />
    </>
  )
}

/** What each art looks like. The pictures say nothing the tile's words do not, so none has a text. */
const Art = ({ card, picture }: HighlightTileProps) => {
  if (card.art === 'photo') return <Photo picture={picture} />

  if (card.art === 'reader') return <Reader />

  if (card.art === 'sticker') {
    return (
      <span className="absolute top-28 -right-10 -rotate-7 rounded-pill bg-linear-to-b from-paper to-text-muted py-5 pr-14 pl-8.5 text-stat text-ink-strong">
        {card.sticker}
      </span>
    )
  }

  if (card.art === 'horizon') {
    return <span className="grain absolute top-44 -right-70 size-90 halo" />
  }

  return <span className="grain absolute top-11 -right-35 size-70 halo" />
}

/** A real request where something went unnoticed, with the number that shows it. */
export const HighlightTile = ({ card, picture }: HighlightTileProps) => {
  const isLarge = card.art === 'photo'

  return (
    <li className={isLarge ? 'max-md:h-107.5 md:col-span-2 md:row-span-2' : 'max-md:h-72.5'}>
      <Link
        to="/skills/$name"
        params={{ name: card.name }}
        className="group relative isolate flex size-full flex-col overflow-hidden rounded-card border border-border bg-bg p-6.5 md:p-8"
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 -z-10"
        >
          <Art
            card={card}
            picture={picture}
          />
        </span>

        <h3
          className={
            isLarge
              ? 'max-w-80 text-subtitle text-text'
              : 'max-w-60 text-body text-pretty text-text'
          }
        >
          {card.text}
        </h3>

        <p
          className={`mt-auto pt-6 text-primary ${isLarge ? '-ml-1 pb-2 text-figure' : 'text-stat'}`}
        >
          {card.value}
        </p>

        <p className="mt-3 text-label text-text-soft transition-colors group-hover:text-mint">
          {t('catalog.highlightSource', { name: card.name })}
        </p>
      </Link>
    </li>
  )
}
