import type { ReactNode } from 'react'

type StepHeadingProps = {
  title: string
  children?: ReactNode
}

/** The title of a centered block, and one line under it. */
export const StepHeading = ({ title, children }: StepHeadingProps) => {
  return (
    <div className="mb-4 text-center">
      <h1 className="text-block text-balance">{title}</h1>

      {children !== undefined && (
        <p className="mt-3.5 text-lead text-balance text-muted">{children}</p>
      )}
    </div>
  )
}
