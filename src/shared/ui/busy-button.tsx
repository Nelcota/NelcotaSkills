import type { ReactNode } from 'react'

import { Spinner } from './spinner'

type BusyButtonProps = {
  children: ReactNode
  /** What the button says while the action runs, such as "Enviando". */
  busyLabel: string
  isBusy: boolean
  className: string
  type?: 'button' | 'submit'
  onClick?: () => void
}

/** A button that says it is working and ignores a second press meanwhile. */
export const BusyButton = ({
  children,
  busyLabel,
  isBusy,
  className,
  type = 'submit',
  onClick,
}: BusyButtonProps) => {
  return (
    <button
      type={type}
      aria-disabled={isBusy}
      onClick={(event) => {
        if (isBusy) {
          event.preventDefault()

          return
        }

        onClick?.()
      }}
      className={className}
    >
      {isBusy && <Spinner />}

      {isBusy ? busyLabel : children}
    </button>
  )
}
