import { t, type TranslationKey } from '#shared/i18n'

import type { LegalTable as Table, LegalText } from '../legal.types'
import { LegalSentence } from './legal-sentence'

const CELL = 'text-left align-top max-md:mt-0.5 max-md:block'
const WIDE_CELL = 'md:border-b md:border-line md:py-3.5 md:pr-5 md:last:pr-0'

type RowProps = {
  row: Table['rows'][number]
  lastLabel: TranslationKey | null
}

const Row = ({ row, lastLabel }: RowProps) => {
  const [name, ...cells] = row

  const labelOf = (cell: LegalText) => (cell === cells.at(-1) ? lastLabel : null)

  return (
    <tr className="max-md:block max-md:border-b max-md:border-line max-md:py-3.5 max-md:first:border-t">
      <th
        scope="row"
        className={`${CELL} ${WIDE_CELL} font-medium text-text`}
      >
        <LegalSentence sentence={name} />
      </th>

      {cells.map((cell) => {
        const label = labelOf(cell)

        return (
          <td
            key={cell.text}
            className={`${CELL} ${WIDE_CELL}`}
          >
            {label !== null && <span className="md:hidden">{t(label)} </span>}

            <LegalSentence sentence={cell} />
          </td>
        )
      })}
    </tr>
  )
}

type LegalTableProps = {
  table: Table
}

/** Facts side by side on a computer; on a phone each row becomes a small block. */
export const LegalTable = ({ table }: LegalTableProps) => {
  return (
    <table className="mt-2 w-full border-collapse max-md:block">
      <thead className="max-md:sr-only">
        <tr>
          {table.heads.map((head) => (
            <th
              key={head}
              scope="col"
              className="border-b border-line pr-5 pb-3.5 text-left text-note font-normal last:pr-0"
            >
              {t(head)}
            </th>
          ))}
        </tr>
      </thead>

      <tbody className="max-md:block">
        {table.rows.map((row) => (
          <Row
            key={row[0].text}
            row={row}
            lastLabel={table.lastLabel ?? null}
          />
        ))}
      </tbody>
    </table>
  )
}
