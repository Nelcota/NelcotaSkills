import type { ReactNode } from 'react'

import { FailureNotice } from '#shared/form'
import { formatMoney } from '#shared/format'
import { t } from '#shared/i18n'
import { BusyButton, DataList, QrCode, Spinner } from '#shared/ui'

import { formatTimeLeft, hideDocument, periodOf } from '../checkout.service'
import type { Quote } from '../checkout.types'
import type { Payment, PendingPix } from '../hooks/use-payment'
import { usePixStatus } from '../hooks/use-pix-status'
import { PixCopy } from './pix-copy'

type PixStepProps = {
  pix: PendingPix
  payment: Payment
  quote: Quote
}

const describeAuthorization = ({ plan, coupon, total, renewal }: Quote) => {
  const amount = formatMoney(renewal)
  const period = periodOf(plan)

  if (coupon === null) return t('checkout.pixStepAuthorize', { amount, period })

  return t('checkout.pixStepAuthorizeCoupon', { today: formatMoney(total), amount, period })
}

const HowToPay = ({ quote }: { quote: Quote }) => {
  return (
    <div className="grid gap-2">
      <ol className="mb-3 grid list-decimal gap-3 pl-5 marker:text-muted">
        <li>{t('checkout.pixStepOpen')}</li>
        <li>{t('checkout.pixStepRead')}</li>
        <li>{describeAuthorization(quote)}</li>
      </ol>

      <output className="flex items-center gap-3 text-muted">
        <Spinner className="text-accent" />

        {t('checkout.pixWaiting')}
      </output>

      <p className="text-note text-muted">{t('checkout.pixMayClose')}</p>
    </div>
  )
}

/** The bank said no, or nobody paid in time: nothing was charged, and another code is one press away. */
const PixOver = ({
  pix,
  payment,
  isRefused,
}: Omit<PixStepProps, 'quote'> & { isRefused: boolean }) => {
  return (
    <div
      role="alert"
      className="grid gap-4"
    >
      <div>
        <p className="text-subheading">
          {t(isRefused ? 'checkout.pixRefused' : 'checkout.pixExpired')}
        </p>

        <p className="mt-1 text-muted">
          <b className="font-semibold text-text">{t('checkout.nothingCharged')}</b>{' '}
          {t(isRefused ? 'checkout.pixRefusedText' : 'checkout.pixExpiredText')}
        </p>
      </div>

      <BusyButton
        type="button"
        isBusy={payment.isBusy}
        busyLabel={t('checkout.payingPix')}
        onClick={() => void payment.payWithPix(pix.order)}
        className="button w-full button-buy"
      >
        {t('checkout.pixAgain')}
      </BusyButton>

      <FailureNotice
        error={payment.error}
        title={t('checkout.pixAgainUnavailable')}
      />
    </div>
  )
}

const PixData = ({ pix, timeLeft }: { pix: PendingPix; timeLeft: number }) => {
  return (
    <DataList
      rows={[
        { label: t('checkout.pixPayer'), value: pix.order.name },
        { label: t('checkout.document'), value: hideDocument(pix.order.document) },
        { label: t('checkout.pixLasts'), value: formatTimeLeft(timeLeft) },
      ]}
    />
  )
}

const Frame = ({ children, onLeave }: { children: ReactNode; onLeave: () => void }) => {
  return (
    <div className="flex animate-enter flex-col gap-6 panel p-5 lg:px-7 lg:py-6.5">
      <h1 className="text-task max-lg:-order-2">{t('checkout.pixTitle')}</h1>

      {children}

      <button
        type="button"
        onClick={onLeave}
        className="flex min-h-11 items-center self-start text-link"
      >
        {t('checkout.changeMethod')}
      </button>
    </div>
  )
}

/** The code to pay with, and the wait for the bank. */
export const PixStep = ({ pix, payment, quote }: PixStepProps) => {
  const { status, timeLeft } = usePixStatus(pix.charge)

  const isOver = status === 'refused' || status === 'expired'

  return (
    <Frame onLeave={payment.leavePix}>
      <div className="grid items-center gap-6 lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:gap-8">
        <div className="mx-auto w-full max-w-60">
          <QrCode
            label={t('checkout.pixImage')}
            code={pix.charge.code}
            isOver={isOver}
          />
        </div>

        {isOver ? (
          <PixOver
            pix={pix}
            payment={payment}
            isRefused={status === 'refused'}
          />
        ) : (
          <HowToPay quote={quote} />
        )}
      </div>

      {!isOver && (
        <>
          <div className="max-lg:-order-1">
            <PixCopy code={pix.charge.code} />
          </div>

          <PixData
            pix={pix}
            timeLeft={timeLeft}
          />
        </>
      )}
    </Frame>
  )
}
