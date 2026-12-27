import type { CodeLine, PreviewView } from '../showcase.types'
import { LARGE_PREVIEW_SIZES, PREVIEW_SIZES } from './media-sizes'

type PreviewMediaProps = {
  view: PreviewView
  alt: string
  /** As wide as half the page, instead of a card's picture. */
  isLarge?: boolean
}

type CodeProps = {
  lines: readonly CodeLine[]
}

const Code = ({ lines }: CodeProps) => {
  return (
    <code className="flex size-full flex-col justify-center overflow-hidden mask-r-from-75% pl-6 font-mono text-note leading-relaxed whitespace-pre text-text-muted">
      {lines.map(({ text, isAdded }) => (
        <span
          key={text}
          className={isAdded ? 'text-mint' : ''}
        >
          {text}
        </span>
      ))}
    </code>
  )
}

/** What a skill delivers, small: it fills the box it is given and shows the top of the result. */
export const PreviewMedia = ({ view, alt, isLarge = false }: PreviewMediaProps) => {
  if (view.kind === 'code') return <Code lines={view.lines} />

  if (view.kind === 'video') {
    return (
      <video
        src={view.src}
        aria-label={alt}
        muted
        playsInline
        preload="metadata"
        className="size-full object-cover object-top"
      />
    )
  }

  return (
    <img
      src={view.src}
      srcSet={view.srcSet ?? undefined}
      sizes={isLarge ? LARGE_PREVIEW_SIZES : PREVIEW_SIZES}
      alt={alt}
      width={view.size?.width}
      height={view.size?.height}
      loading="lazy"
      decoding="async"
      className="size-full object-cover object-top"
    />
  )
}
