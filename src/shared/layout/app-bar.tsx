import type { ReactNode } from 'react'

import { LiveTitle } from './live-title'
import { PageLight } from './page-light'

type AppBarProps = {
  title: string
  object?: ReactNode
  /** The way to the page this one belongs to. */
  back?: ReactNode
  /** What goes at the other end of the line. */
  children?: ReactNode
}

/** The title of a page of the customer's area, over the light of the brand. */
export const AppBar = ({ title, object, back, children }: AppBarProps) => {
  return (
    <div
      className={`px-gutter py-6 lg:px-7 lg:pb-10 ${back === undefined ? 'lg:pt-14' : 'max-lg:pt-3 lg:pt-7'}`}
    >
      <PageLight />

      {back !== undefined && <div className="mb-4 flex">{back}</div>}

      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <LiveTitle
          title={title}
          object={object}
          className="text-page"
        />

        {children}
      </div>
    </div>
  )
}
