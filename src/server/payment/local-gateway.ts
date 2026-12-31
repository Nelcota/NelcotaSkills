import type { Charge, Gateway } from './gateway.ts'

/** A Pix pays itself after this long. */
const PIX_PAID_AFTER_MS = 6000

/** The bank refuses the first card at once, and the second only when the plan renews. */
const REFUSED_CARD = '4000000000000002'
const FAILS_LATER_CARD = '4000000000000341'

const FAILS_LATER = 'local-card-that-fails-later'

/** A name with this word shows the bank refusing a Pix. */
const REFUSED_NAME = 'recusado'

const chargeOf = ({ cardToken, renewsOn }: Charge) => {
  return cardToken === FAILS_LATER && renewsOn !== null ? 'refused' : 'paid'
}

const statusOf = ({ createdAt, name }: Charge) => {
  if (Date.now() - createdAt.getTime() < PIX_PAID_AFTER_MS) return 'waiting'

  return name.toLowerCase().includes(REFUSED_NAME) ? 'refused' : 'paid'
}

/** Stands in for the company that charges, on a developer's computer. No money moves. */
export const localGateway: Gateway = {
  keepCard: ({ number }) => {
    const digits = number.replaceAll(/\D/g, '')

    if (digits === REFUSED_CARD) return Promise.resolve(null)

    return Promise.resolve(digits === FAILS_LATER_CARD ? FAILS_LATER : 'local-card')
  },
  charge: (charge) => Promise.resolve(chargeOf(charge)),
  createPixCode: ({ id }) => {
    return Promise.resolve(`00020126580014br.gov.bcb.pix-SIMULACAO-NELCOTASKILLS-${id}`)
  },
  readPix: (charge) => Promise.resolve(statusOf(charge)),
  closePix: (charge) => Promise.resolve(statusOf(charge) === 'paid' ? 'paid' : 'closed'),
  refund: () => Promise.resolve(),
}
