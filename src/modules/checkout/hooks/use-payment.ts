import { useState } from 'react'

import { backend, type CardData, type Order, type PixCharge, useAction } from '#shared/backend'
import { focusTitle } from '#shared/form'

export type PendingPix = {
  order: Order
  charge: PixCharge
}

/** Sends the order to the bank. A card answers right away; a Pix gives a code to pay with. */
export const usePayment = () => {
  const [pix, setPix] = useState<PendingPix | null>(null)
  const { isBusy, error, run, clearError } = useAction<'refused'>()

  const payWithCard = async (order: Order, card: CardData) => {
    const outcome = await run(() => backend.billing.payWithCard({ order, card }))

    if (outcome.ok) focusTitle()

    return outcome.ok || outcome.error !== 'refused'
  }

  const payWithPix = async (order: Order) => {
    const outcome = await run(() => backend.billing.createPix(order))

    if (!outcome.ok) return

    setPix({ order, charge: outcome.value })
    focusTitle()
  }

  /** By Pix when there is no card. False when the bank refused the card. */
  const pay = async (order: Order, card: CardData | null) => {
    if (card !== null) return payWithCard(order, card)

    await payWithPix(order)

    return true
  }

  const leavePix = () => {
    setPix(null)
    clearError()
    focusTitle()
  }

  return { pix, isBusy, error, pay, payWithPix, leavePix, clearError }
}

export type Payment = ReturnType<typeof usePayment>
