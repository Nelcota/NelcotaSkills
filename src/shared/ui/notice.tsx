import type { ReactNode } from 'react'

type NoticeProps = {
  title: string
  children?: ReactNode
  /** A button or link that solves it, at the end. */
  action?: ReactNode
}

/** Something the person should know that is not their mistake: no connection, a payment that failed. */
export const Notice = ({ title, children, action }: NoticeProps) => {
  return (
    <output className="tile flex animate-enter flex-wrap items-center justify-between gap-x-6 gap-y-4 px-5 py-4 lg:pr-4">
      <div className="min-w-0 flex-1 basis-64">
        <p className="flex items-center gap-2.5 font-semibold">
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-pill bg-accent"
          />

          {title}
        </p>

        {children !== undefined && <div className="mt-0.5 text-muted">{children}</div>}
      </div>

      {action}
    </output>
  )
}
