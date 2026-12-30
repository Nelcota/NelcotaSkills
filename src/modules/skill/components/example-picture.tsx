import type { CSSProperties } from 'react'

import { TrustedHtml } from '#shared/html'

import type { ExampleSide } from '../skill.types'

type ExamplePictureProps = {
  side: ExampleSide
  /** What the side shows, such as "Texto legível: Antes". */
  label: string
  /** The sizes attribute of the picture in the place it is shown. */
  sizes: string
  /** Covered by the other side, so nobody reaches it. */
  isCovered?: boolean
  className?: string
  style?: CSSProperties | undefined
}

/** One side of a before and after, filling the stage around it: a picture or a sheet of code. */
export const ExamplePicture = ({
  side,
  label,
  sizes,
  isCovered = false,
  className = '',
  style,
}: ExamplePictureProps) => {
  if (side.kind === 'code') {
    return (
      <figure
        aria-label={label}
        inert={isCovered}
        style={style}
        className={`absolute inset-0 ${className}`}
      >
        <TrustedHtml
          html={side.html}
          className="markdown size-full"
        />
      </figure>
    )
  }

  return (
    <img
      src={side.src}
      srcSet={side.srcSet ?? undefined}
      sizes={side.srcSet === null ? undefined : sizes}
      alt={label}
      width={side.size?.width}
      height={side.size?.height}
      draggable={false}
      inert={isCovered}
      style={style}
      className={`absolute inset-0 size-full object-cover object-top-left ${className}`}
    />
  )
}
