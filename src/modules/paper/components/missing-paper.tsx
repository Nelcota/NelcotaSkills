import type { ReactNode } from 'react'

import { AppBar, BackButton } from '#shared/layout'

type MissingPaperProps = {
  title: string
  text: string
  /** Where to look for it. */
  children: ReactNode
}

/** An address of a receipt or a contract this account does not have. */
export const MissingPaper = ({ title, text, children }: MissingPaperProps) => {
  return (
    <>
      <AppBar
        title={title}
        back={<BackButton to="/assinatura" />}
      />

      <div className="grid justify-items-start gap-6 px-gutter pb-12 text-lead lg:px-7">
        <p className="text-muted">{text}</p>
        {children}
      </div>
    </>
  )
}
