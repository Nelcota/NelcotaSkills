import { READER_IMAGE, STATUE_IMAGE } from '#shared/illustration'

import type { HighlightCard } from '../catalog.types'

type HighlightArtProps = {
  card: HighlightCard
}

const PICTURE =
  'absolute object-cover transition-[scale] duration-500 ease-out-soft group-hover:scale-102 motion-reduce:transition-none'

const Statue = () => {
  return (
    <>
      <img
        src={STATUE_IMAGE}
        alt=""
        loading="lazy"
        decoding="async"
        className={`${PICTURE} inset-x-0 top-23 h-[calc(100%-5.75rem)] w-full mask-t-from-66% mask-t-to-100% object-top md:max-lg:left-auto md:max-lg:w-3/5 md:max-lg:mask-l-from-60%`}
      />

      <span className="absolute inset-0 bg-linear-to-t from-bg/85 to-transparent to-40%" />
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
        className={`${PICTURE} inset-y-0 right-0 h-full w-[57%] mask-l-from-28% mask-l-to-92% object-[40%_0%]`}
      />

      <span className="absolute inset-0 bg-linear-to-t from-bg/85 to-transparent to-45%" />
    </>
  )
}

/** What each art looks like. The pictures say nothing the card's words do not, so none has a text. */
const Art = ({ card }: HighlightArtProps) => {
  if (card.art === 'statue') return <Statue />

  if (card.art === 'reader') return <Reader />

  if (card.art === 'sticker') {
    return (
      <span className="absolute top-26 -right-8 -rotate-7 rounded-pill bg-linear-to-b from-paper to-text-muted py-5 pr-14 pl-8.5 text-heading text-ink-strong">
        {card.sticker}
      </span>
    )
  }

  if (card.art === 'horizon') {
    return <span className="grain absolute top-1/2 -right-2/5 aspect-square w-4/5 halo" />
  }

  return <span className="grain absolute top-1/5 -right-1/5 aspect-square w-3/5 halo" />
}

export const HighlightArt = ({ card }: HighlightArtProps) => {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-0 -z-10"
    >
      <Art card={card} />
    </span>
  )
}
