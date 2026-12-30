import type { ReactNode } from 'react'

type SettingRowProps = {
  label: string
  value: ReactNode
  /** The value is something good that is on. */
  isGood?: boolean
  /** What can be done about it. */
  children?: ReactNode
}

/** One thing of the account: what it is, how it is, and the button that changes it. */
export const SettingRow = ({ label, value, isGood = false, children }: SettingRowProps) => {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="min-w-0 flex-1 basis-28">
        <p className="text-note text-muted">{label}</p>

        <p className={`wrap-anywhere ${isGood ? 'text-good' : ''}`}>{value}</p>
      </div>

      {children}
    </div>
  )
}
