import type { CardData, Order } from '#contract'
import type { SignedIn } from '#server/auth'
import { readToday } from '#server/clock'
import { done, failed } from '#server/http'
import { openGateway } from '#server/payment'

import { addPurchase, canOrder, setStatus } from './order.ts'
import { closeOpenPix, sendReceipt } from './pix.ts'
import { withTurn } from './rows.ts'
import { settle } from './settle.ts'

const SHOWN_DIGITS = 4

export const readDigits = ({ number }: CardData) => {
  return number.replaceAll(/\D/g, '').slice(-SHOWN_DIGITS)
}

export const payWithCard = async (
  person: SignedIn,
  { order, card }: { order: Order; card: CardData },
) => {
  const { id, email } = person.user

  if (!(await canOrder(id))) return failed('unavailable')

  const gateway = openGateway()
  const [today, cardToken] = await Promise.all([readToday(), gateway.keepCard(card)])

  if (cardToken === null) return failed('refused')

  const method = { method: 'card', cardToken, cardDigits: readDigits(card) } as const

  const outcome = await withTurn(id, async (store) => {
    const before = await closeOpenPix(store, id)

    // Paid by Pix a moment ago: the plan is on, and the card is left alone.
    if (before !== null) return done(before.receipt)

    const bought = await addPurchase(store, person, order, method)

    if (bought === null) return failed('unavailable')

    if ((await gateway.charge(bought)) !== 'paid') {
      await setStatus(store, bought.id, 'refused')

      return failed('refused')
    }

    return done(await settle(store, bought, today))
  })

  if (!outcome.ok) return outcome

  await sendReceipt(email, outcome.value)

  return done(null)
}
