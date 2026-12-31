import { Navigate } from '@tanstack/react-router'
import { useState } from 'react'

import { type Session, useIsReady, useSession } from '#shared/backend'
import { t } from '#shared/i18n'
import { GoOnce, usePlanSearch, useSessionProblem } from '#shared/router'
import { Spinner } from '#shared/ui'

import { isSubscribed } from '../checkout.service'
import { useCheckout } from '../hooks/use-checkout'
import { AlreadySubscribed } from './already-subscribed'
import { CheckoutForm } from './checkout-form'
import { CheckoutFrame } from './checkout-frame'
import { OrderSummary, TotalDisclosure } from './order-summary'
import { PaymentConfirmed } from './payment-confirmed'
import { PixStep } from './pix-step'

type PurchaseProps = {
  session: Session
}

const TITLE = 'mb-7 text-center text-title lg:mb-10'

const Order = ({ session }: PurchaseProps) => {
  const { plano } = usePlanSearch()
  const checkout = useCheckout(
    session.account.name ?? '',
    plano === 'anual' ? 'yearly' : 'monthly',
  )

  const { area, quote, coupon, payment } = checkout
  const { pix } = payment

  return (
    <>
      <TotalDisclosure quote={quote} />

      {pix === null ? (
        <h1 className={TITLE}>{t('checkout.title')}</h1>
      ) : (
        <p className={TITLE}>{t('checkout.title')}</p>
      )}

      <div
        ref={area}
        className="split-wide"
      >
        {pix === null ? (
          <CheckoutForm
            checkout={checkout}
            email={session.account.email}
          />
        ) : (
          <PixStep
            key={pix.charge.expiresAt}
            pix={pix}
            payment={payment}
            quote={quote}
          />
        )}

        <OrderSummary
          quote={quote}
          coupon={coupon}
          isOpen={pix === null}
        />
      </div>
    </>
  )
}

/** Remembers whether the person arrived subscribed, to tell them from who has just paid. */
const Purchase = ({ session }: PurchaseProps) => {
  const [wasSubscribed] = useState(() => isSubscribed(session))

  if (wasSubscribed) {
    return (
      <CheckoutFrame step={null}>
        <AlreadySubscribed email={session.account.email} />
      </CheckoutFrame>
    )
  }

  if (isSubscribed(session)) {
    return (
      <CheckoutFrame step={2}>
        <PaymentConfirmed session={session} />
      </CheckoutFrame>
    )
  }

  return (
    <CheckoutFrame step={1}>
      <Order session={session} />
    </CheckoutFrame>
  )
}

/** The payment. It needs an account, so who has none goes to create one first. */
export const CheckoutPage = () => {
  const planSearch = usePlanSearch()
  const isReady = useIsReady()
  const problem = useSessionProblem()
  const session = useSession()

  if (problem !== null) return problem

  if (session !== null) return <Purchase session={session} />

  if (isReady) {
    return (
      <GoOnce>
        <Navigate
          to="/criar-conta"
          search={planSearch}
          replace
        />
      </GoOnce>
    )
  }

  return (
    <CheckoutFrame step={1}>
      <h1 className={TITLE}>{t('checkout.title')}</h1>

      <p className="flex items-center gap-3 text-muted">
        <Spinner />

        {t('app.loading')}
      </p>
    </CheckoutFrame>
  )
}
