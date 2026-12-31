import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react'

import { useArrival } from '#shared/motion'

const SLICES = [0, 1, 2, 3, 4, 5, 6] as const

type HomeTitleProps = {
  id: string
  children: ReactNode
  /** It comes in slices along the cut of the mark, and they fit together. */
  isSliced?: boolean
  className?: string
}

/** How far each slice starts from its place: uneven, but always the same. */
const slideOf = (index: number): CSSProperties => ({
  '--way': (index % 2 === 0 ? -1 : 1) * (0.7 + ((index * 0.37) % 0.6)),
})

/** Cuts the slices to the size the title has, and again when it wraps in another way. */
const cut = (title: HTMLElement) => {
  const { offsetWidth: width, offsetHeight: height } = title
  const step = (width + height) / SLICES.length

  for (const [index, slice] of title.querySelectorAll<HTMLElement>('[data-slice]').entries()) {
    const from = index * step - 0.5
    const to = (index + 1) * step + 0.5

    slice.style.clipPath = `polygon(${from + 30}px -30px, ${to + 30}px -30px, ${to - height - 30}px ${height + 30}px, ${from - height - 30}px ${height + 30}px)`
  }
}

/** A title of the home page. It rises to its place with the scroll, and its object wakes there. */
export const HomeTitle = ({
  id,
  children,
  isSliced = false,
  className = '',
}: HomeTitleProps) => {
  const title = useRef<HTMLHeadingElement>(null)

  useArrival(title, {
    from: 0.02,
    length: 0.38,
    onProgress: (progress) => {
      const eased = 1 - (1 - progress) ** 3

      title.current?.style.setProperty('--arrived', String(eased))
      title.current?.setAttribute('data-placed', String(eased > 0.998))
    },
  })

  useEffect(() => {
    const element = title.current

    if (element === null || !isSliced) return

    const observer = new ResizeObserver(() => cut(element))

    observer.observe(element)

    return () => observer.disconnect()
  }, [isSliced])

  return (
    <h2
      ref={title}
      id={id}
      data-sliced={isSliced}
      className={`home-title ${className}`}
    >
      <span className="home-title-whole">{children}</span>

      {isSliced &&
        SLICES.map((index) => (
          <span
            key={index}
            data-slice=""
            aria-hidden="true"
            style={slideOf(index)}
          >
            {children}
          </span>
        ))}
    </h2>
  )
}
