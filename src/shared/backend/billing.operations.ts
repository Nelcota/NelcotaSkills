import { createServerFn } from '@tanstack/react-start'

import { z } from '#contract'
import * as billing from '#server/billing'
import { asPerson } from '#server/visits'

import {
  cardOrderSchema,
  couponSchema,
  newCardSchema,
  orderSchema,
  planChoiceSchema,
} from './backend.schema'

/** The calls about what is paid. */

export const checkCoupon = createServerFn({ method: 'POST' })
  .validator(couponSchema)
  .handler(({ data }) =>
    asPerson('checkCoupon', ({ user }) => billing.checkCoupon(user.id, data)),
  )

export const payWithCard = createServerFn({ method: 'POST' })
  .validator(cardOrderSchema)
  .handler(({ data }) => asPerson('payWithCard', (person) => billing.payWithCard(person, data)))

export const createPix = createServerFn({ method: 'POST' })
  .validator(orderSchema)
  .handler(({ data }) => asPerson('createPix', (person) => billing.createPix(person, data)))

export const readPix = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() => asPerson('readPix', (person) => billing.readPix(person)))

export const changePlan = createServerFn({ method: 'POST' })
  .validator(planChoiceSchema)
  .handler(({ data }) =>
    asPerson('changePlan', (person) => billing.changePlan(person, data.plan)),
  )

export const keepPlan = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() => asPerson('keepPlan', (person) => billing.keepPlan(person)))

export const payWithPixFromNowOn = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() =>
    asPerson('payWithPixFromNowOn', (person) => billing.payWithPixFromNowOn(person)),
  )

export const payWithCardFromNowOn = createServerFn({ method: 'POST' })
  .validator(newCardSchema)
  .handler(({ data }) =>
    asPerson('payWithCardFromNowOn', (person) =>
      billing.payWithCardFromNowOn(person, data.card),
    ),
  )

export const stopRenewal = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() => asPerson('stopRenewal', (person) => billing.stopRenewal(person)))

export const askRefund = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() => asPerson('askRefund', (person) => billing.askRefund(person)))

export const renewAgain = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() => asPerson('renewAgain', (person) => billing.renewAgain(person)))
