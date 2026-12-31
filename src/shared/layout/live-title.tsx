import type { ReactNode } from 'react'

type LiveTitleProps = {
  title: string
  /** A small thing that moves inside the title. Only for the eyes. */
  object?: ReactNode
  /** After how many words the object comes. */
  after?: number
  className?: string
}

/** The title of a page, which may have something alive between two of its words. */
export const LiveTitle = ({ title, object, after = 1, className = '' }: LiveTitleProps) => {
  if (object === undefined) return <h1 className={`min-w-0 ${className}`}>{title}</h1>

  const words = title.split(' ')
  const end = words.slice(after).join(' ')

  return (
    <h1 className={`min-w-0 ${className}`}>
      {words.slice(0, after).join(' ')}{' '}
      <span
        aria-hidden="true"
        className="mx-[0.08em] inline-grid h-[0.8em] min-w-[0.8em] place-items-center align-[-0.08em]"
      >
        {object}
      </span>
      {end === '' ? '' : ` ${end}`}
    </h1>
  )
}
