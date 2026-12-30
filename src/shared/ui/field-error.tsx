import type { ReactNode } from 'react'

import { Icon } from './icon'

/** What is wrong, and how to fix it. */
export type FieldProblem = {
  problem: string
  /** Words, or a link that solves it. */
  fix: ReactNode
}

type FieldErrorProps = FieldProblem & {
  id: string
}

/** The message under a field or a choice: the problem in red, then the way out. */
export const FieldError = ({ id, problem, fix }: FieldErrorProps) => {
  return (
    <p
      id={id}
      role="alert"
      className="mt-2 flex gap-2 text-note text-text"
    >
      <Icon
        name="warning"
        className="mt-0.5 size-4.5 shrink-0 text-error"
      />

      <span>
        <b className="font-medium text-error">{problem}</b> {fix}
      </span>
    </p>
  )
}
