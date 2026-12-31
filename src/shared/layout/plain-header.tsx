import type { ReactNode } from 'react'

import { BrandLink } from './brand-link'

type PlainHeaderProps = {
  to?: '/' | '/minhas-skills'
  /** What goes at the other end of the line. */
  children?: ReactNode
}

/** The brand at the left and whatever the page needs at the right. */
export const PlainHeader = ({ to = '/', children }: PlainHeaderProps) => {
  return (
    <header className="page flex flex-wrap items-center justify-between gap-x-6 gap-y-1 pt-3 lg:pt-6 print:hidden">
      <BrandLink to={to} />

      {children}
    </header>
  )
}
