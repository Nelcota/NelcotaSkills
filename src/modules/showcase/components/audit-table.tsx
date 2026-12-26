import type { AuditRow, SkillAudit } from '#contract'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { auditState, countOpen } from '../showcase.service'

type AuditTableProps = {
  /** The skill the numbers come from, for who hears the table instead of seeing it. */
  name: string
  audit: SkillAudit
  /** How many rows, from the top, the skill has closed so far. */
  fixed: number
}

const ROW_TONES = {
  fine: '',
  fixed: '',
  open: 'bg-alert',
} as const

const MARK_TONES = {
  fine: 'border border-dashed border-field-edge',
  fixed: 'bg-mint-tint text-mint',
  open: 'bg-bg text-error',
} as const

const RESULT_TONES = {
  fine: 'text-text-soft',
  fixed: 'text-mint',
  open: 'text-error',
} as const

const HEAD = 'border-l border-line pt-0 pb-16 pl-3 text-left align-top font-normal'

const CELL = 'h-11.5 truncate px-1.5 sm:px-3 transition-colors duration-500'

type RowProps = {
  row: AuditRow
  number: number
  isFixed: boolean
}

const Row = ({ row, number, isFixed }: RowProps) => {
  const state = auditState(row, isFixed)
  const cell = `${CELL} ${ROW_TONES[state]}`

  return (
    <tr>
      <td className={`${cell} rounded-l-row text-text-muted max-xl:hidden`}>{number}</td>

      <td className={`${cell} max-xl:rounded-l-row`}>
        <span
          aria-hidden="true"
          className={`grid size-6 place-items-center rounded-pill transition-colors duration-500 ${MARK_TONES[state]}`}
        >
          {state === 'fixed' && (
            <Icon
              name="check"
              className="size-3.5"
            />
          )}

          {state === 'open' && <span className="h-2.5 w-0.5 rounded-pill bg-current" />}
        </span>
      </td>

      <td className={cell}>{row.item}</td>

      <td className={cell}>{row.place}</td>

      <td className={`${cell} rounded-r-row ${RESULT_TONES[state]}`}>
        {state === 'open' ? row.before : row.after}
      </td>
    </tr>
  )
}

/** What a real run of a skill found, row by row, the open ones in red until the skill closes them. */
export const AuditTable = ({ name, audit, fixed }: AuditTableProps) => {
  const { columns, rows } = audit
  const open = countOpen(rows, fixed)

  return (
    <table className="w-full table-fixed border-separate border-spacing-y-1.5 text-label text-text-soft">
      <caption className="sr-only">{t('showcase.auditOf', { name })}</caption>

      <colgroup>
        <col className="w-10 max-xl:hidden" />
        <col className="w-9.5 sm:w-12" />
        <col className="w-[24%] sm:w-[22%]" />
        <col />
        <col className="w-17 sm:w-24" />
      </colgroup>

      <thead className="text-text-muted max-xl:sr-only">
        <tr>
          <td
            colSpan={2}
            aria-hidden="true"
          />

          <th className={HEAD}>{columns.item}</th>

          <th className={HEAD}>{columns.place}</th>

          <th className={HEAD}>
            {columns.result}

            <span className={`block text-note ${open > 0 ? 'text-error' : 'text-mint'}`}>
              {open} {t(open === 1 ? 'showcase.auditOpenOne' : 'showcase.auditOpenOther')}
            </span>
          </th>
        </tr>
      </thead>

      <tbody>
        {rows.map((row, index) => (
          <Row
            key={`${row.item}:${row.place}`}
            row={row}
            number={index + 1}
            isFixed={index < fixed}
          />
        ))}
      </tbody>
    </table>
  )
}
