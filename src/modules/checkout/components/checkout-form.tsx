import type { ReactNode, SyntheticEvent } from 'react'

import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton } from '#shared/ui'

import { describePayment } from '../checkout.service'
import type { Checkout } from '../hooks/use-checkout'
import { Authorization } from './authorization'
import { BuyerSection } from './buyer-section'
import { ContractSummary } from './contract-summary'
import { CouponBox } from './coupon-box'
import { MethodPicker } from './method-picker'
import { PlanPicker } from './plan-picker'
import { SecureNote } from './secure-note'

type CheckoutFormProps = {
  checkout: Checkout
  email: string
}

type PartProps = {
  id: string
  title: string
  children: ReactNode
}

const Part = ({ id, title, children }: PartProps) => {
  return (
    <section
      aria-labelledby={id}
      className="grid gap-4.5 p-5 lg:px-9 lg:py-6"
    >
      <h2
        id={id}
        className="text-chapter"
      >
        {title}
      </h2>

      {children}
    </section>
  )
}

const PayButton = ({ checkout }: { checkout: Checkout }) => {
  const { quote, method, payment } = checkout
  const isRetry = payment.error === 'offline' || payment.error === 'unavailable'

  return (
    <>
      <FailureNotice
        error={payment.error}
        title={t('checkout.payUnavailable')}
        reassurance={t('checkout.nothingCharged')}
      />

      <BusyButton
        isBusy={payment.isBusy}
        busyLabel={t(method === 'pix' ? 'checkout.payingPix' : 'checkout.payingCard')}
        className="button w-full button-buy"
      >
        {isRetry ? t('ui.retry') : describePayment(quote, method)}
      </BusyButton>
    </>
  )
}

/** What comes after the choice of how to pay, down to the button. */
const Closing = ({ checkout }: { checkout: Checkout }) => {
  const { quote, coupon, authorization } = checkout

  return (
    <>
      <div className="mt-3 grid gap-6 lg:hidden">
        <CouponBox
          id="cupom-no-formulario"
          coupon={coupon}
          discount={quote.couponDiscount}
        />

        <ContractSummary quote={quote} />
      </div>

      <div className="my-3">
        <Authorization
          quote={quote}
          authorization={authorization}
        />
      </div>

      <PayButton checkout={checkout} />

      <SecureNote />
    </>
  )
}

/** Everything that is asked before paying, in one block. */
export const CheckoutForm = ({ checkout, email }: CheckoutFormProps) => {
  const { quote, method, buyer } = checkout

  const submit = async (event: SyntheticEvent) => {
    event.preventDefault()
    await checkout.pay()
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      className="panel py-2 lg:py-4"
    >
      <Part
        id="plano-titulo"
        title={t('checkout.plan')}
      >
        <PlanPicker
          plan={quote.plan}
          onChoose={(plan) => void checkout.choosePlan(plan)}
        />
      </Part>

      <Part
        id="dados-titulo"
        title={t('checkout.yourData')}
      >
        <BuyerSection
          email={email}
          buyer={buyer}
        />
      </Part>

      <Part
        id="forma-titulo"
        title={t('checkout.method')}
      >
        <MethodPicker
          method={method}
          plan={quote.plan}
          buyer={buyer}
          onChoose={checkout.chooseMethod}
        />

        <Closing checkout={checkout} />
      </Part>
    </form>
  )
}
