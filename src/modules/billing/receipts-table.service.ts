import type { Receipt } from '#shared/backend'
import type { Period } from '#shared/calendar'
import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'

import { describeMethod } from './billing.service'
import type { ReceiptFile } from './billing.types'

/** Without it, Excel reads the accents wrong. */
const BYTE_ORDER_MARK = '\uFEFF'

/** Without the sign and the separator of thousands, so a spreadsheet adds it up. */
const toNumber = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')

const rowOf = ({ id, paidOn, plan, method, discount, total, refundedOn }: Receipt) => [
  id,
  formatDay(paidOn, 'numeric'),
  t(plan === 'yearly' ? 'billing.yearly' : 'billing.monthly'),
  describeMethod(method),
  toNumber(discount?.amount ?? 0),
  toNumber(total),
  t(refundedOn === null ? 'billing.paid' : 'billing.refunded'),
]

/** The receipts of a list as a spreadsheet, for the person or for who does their accounts. */
export const receiptsTable = (receipts: readonly Receipt[], period: Period): ReceiptFile => {
  const head = [
    t('billing.columnNumber'),
    t('billing.columnDate'),
    t('billing.columnPlan'),
    t('billing.columnMethod'),
    t('billing.columnDiscount'),
    t('billing.columnTotal'),
    t('billing.columnState'),
  ]
  const lines = [head, ...receipts.map(rowOf)].map((cells) => cells.join(';'))

  return {
    name: `NelcotaSkills-recibos-${period.from}-a-${period.to}.csv`,
    type: 'text/csv;charset=utf-8',
    text: BYTE_ORDER_MARK + lines.join('\r\n'),
  }
}
