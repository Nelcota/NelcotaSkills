import { type ReactNode, use } from 'react'

import { LiveTitle } from '#shared/layout'

import { InsideAccount } from '../hooks/inside-account'

type ConnectHeadingProps = {
  title: string
  object?: ReactNode
  /** After how many words of the title the object comes. */
  after?: number
  children: ReactNode
}

/** The title of a step, and one line under it. */
export const ConnectHeading = ({ children, ...title }: ConnectHeadingProps) => {
  const isInside = use(InsideAccount)

  if (isInside) {
    return (
      <div className="mb-3">
        <LiveTitle
          {...title}
          className="text-page"
        />

        <p className="mt-3 text-lead text-pretty text-muted">{children}</p>
      </div>
    )
  }

  return (
    <div className="text-center [--title-size:var(--text-block)]">
      <LiveTitle
        {...title}
        className="text-block text-balance"
      />

      <p className="mt-4 text-lead text-balance text-muted">{children}</p>
    </div>
  )
}
