import { t } from '#shared/i18n'

import type { Paper } from '../paper.types'

const HEAD = 'border-b border-paper-edge pb-3 text-note font-normal text-paper-muted'
const CELL = 'border-b border-paper-row py-3 align-top'

const LinesHead = () => {
  return (
    <thead>
      <tr>
        <th
          scope="col"
          className={HEAD}
        >
          {t('paper.what')}
        </th>

        <th
          scope="col"
          className={`max-md:hidden ${HEAD}`}
        >
          {t('paper.period')}
        </th>

        <th
          scope="col"
          className={`text-right ${HEAD}`}
        >
          {t('paper.amount')}
        </th>
      </tr>
    </thead>
  )
}

type PaperLinesProps = Pick<Paper, 'lines' | 'total'>

/** What was paid and the total. On a phone the period goes under what it is about. */
export const PaperLines = ({ lines, total }: PaperLinesProps) => {
  if (total === null) return null

  return (
    <>
      <table className="w-full border-collapse text-left">
        <LinesHead />

        <tbody>
          {lines.map(({ what, period, amount }) => (
            <tr key={what}>
              <th
                scope="row"
                className={`pr-4 font-medium ${CELL}`}
              >
                {what}
                <span className="block font-normal text-paper-muted md:hidden">{period}</span>
              </th>

              <td className={`pr-4 text-paper-muted max-md:hidden ${CELL}`}>{period}</td>

              <td
                className={`text-right whitespace-nowrap text-paper-muted tabular-nums ${CELL}`}
              >
                {amount}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="flex flex-wrap items-baseline justify-between gap-x-4 pt-5 pb-8 font-semibold">
        {total.label}
        <strong className="text-task tabular-nums">{total.value}</strong>
      </p>
    </>
  )
}
