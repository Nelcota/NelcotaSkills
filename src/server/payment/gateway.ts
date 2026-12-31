import type { CardData } from '#contract'
import { readConfig } from '#server/config'

import { localGateway } from './local-gateway.ts'

type ChargeStatus = 'paid' | 'refused' | 'waiting'

export type Charge = {
  /** The purchase. The company charges once for each, even when it is asked again. */
  id: string
  /** In cents. */
  total: number
  name: string
  /** Null is Pix. */
  cardToken: string | null
  /** The day it renews, or null for the first one. */
  renewsOn: string | null
  createdAt: Date
}

/**
 * What the site asks of the company that charges. Before a real one comes in here: the purchase
 * has to be written before the charge is asked for, and the notices of the company read, so that
 * a payment is found again when the site stops halfway.
 */
export type Gateway = {
  /** Trades the number for a token: the number is never kept here. Null when the bank refuses. */
  keepCard: (card: CardData) => Promise<string | null>
  charge: (charge: Charge) => Promise<ChargeStatus>
  /** The text a bank app reads to pay by Pix. */
  createPixCode: (charge: Charge) => Promise<string>
  readPix: (charge: Charge) => Promise<ChargeStatus>
  /** Ends a Pix, so nobody can pay it anymore. One that was paid before that stays paid. */
  closePix: (charge: Charge) => Promise<'closed' | 'paid'>
  /** Gives the whole amount back. */
  refund: (id: string) => Promise<void>
}

/** Who charges. The company that will do it for real comes in here. */
export const openGateway = (): Gateway => {
  if (!readConfig().IS_LOCAL) throw new Error('No company charges for the site yet.')

  return localGateway
}
