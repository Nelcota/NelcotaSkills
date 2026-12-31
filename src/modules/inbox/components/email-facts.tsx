import { DataList } from '#shared/ui'

type EmailFactsProps = {
  rows: readonly { label: string; value: string }[]
}

/** The facts of the message, on the paper. */
export const EmailFacts = ({ rows }: EmailFactsProps) => {
  return (
    <div className="mt-6 first:mt-0">
      <DataList
        rows={rows}
        isPaper
      />
    </div>
  )
}
