import type { ReactNode } from 'react'

type DataRow = {
  label: string
  value: ReactNode
}

type DataListProps = {
  rows: readonly DataRow[]
  /** On the light paper of receipts and e-mails. */
  isPaper?: boolean
}

/** Facts in rows: the name at the left, the value at the right. */
export const DataList = ({ rows, isPaper = false }: DataListProps) => {
  const line = isPaper ? 'border-paper-line' : 'border-line'
  const label = isPaper ? 'text-paper-muted' : 'text-muted'

  return (
    <dl className={`border-t ${line}`}>
      {rows.map((row) => (
        <div
          key={row.label}
          className={`flex justify-between gap-5 border-b py-3 ${line}`}
        >
          <dt className={label}>{row.label}</dt>

          <dd className="min-w-0 text-right font-medium wrap-break-word tabular-nums">
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
