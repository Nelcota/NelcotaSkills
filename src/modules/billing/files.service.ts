import { buildContract, buildReceipt, toPaperFile } from '#modules/paper'
import type { Account, Receipt, Session } from '#shared/backend'
import type { Period } from '#shared/calendar'

import type { ReceiptFile } from './billing.types'

export const receiptFile = (receipt: Receipt, account: Account): ReceiptFile => {
  return toPaperFile(`NelcotaSkills-recibo-${receipt.id}`, [buildReceipt(receipt, account)])
}

/** Every receipt of a list in one file, a sheet for each. */
export const receiptsFile = (
  receipts: readonly Receipt[],
  { from, to }: Period,
  account: Account,
) => {
  return toPaperFile(
    `NelcotaSkills-recibos-${from}-a-${to}`,
    receipts.map((receipt) => buildReceipt(receipt, account)),
  )
}

export const contractFile = (session: Session): ReceiptFile => {
  const contract = buildContract(session)

  return toPaperFile('NelcotaSkills-contrato', contract === null ? [] : [contract])
}
