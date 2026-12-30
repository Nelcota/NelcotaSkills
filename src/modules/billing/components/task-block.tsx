import type { ReactNode } from 'react'

import { AppBar, BackButton } from '#shared/layout'

type TaskBlockProps = {
  title: string
  /** Two blocks side by side instead of one. */
  isWide?: boolean
  children: ReactNode
}

/** One task of the subscription on a page of its own, with the way back. */
export const TaskBlock = ({ title, isWide = false, children }: TaskBlockProps) => {
  return (
    <>
      <AppBar
        title={title}
        back={<BackButton to="/assinatura" />}
      />

      <div
        className={`grid px-gutter pb-12 lg:px-7 ${isWide ? 'gap-3 xl:grid-cols-3 xl:items-start' : 'max-w-task gap-5.5'}`}
      >
        {children}
      </div>
    </>
  )
}
