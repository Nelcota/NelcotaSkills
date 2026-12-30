import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { t } from '#shared/i18n'
import { PlainHeader, StepsNav } from '#shared/layout'
import { Blades, ToDefine } from '#shared/ui'

type CheckoutFrameProps = {
  children: ReactNode
  /** The step the header shows; none for who is not buying. */
  step: 1 | 2 | null
}

/** Who sells, as the law asks near a purchase. */
const Company = () => {
  return (
    <footer className="page flex flex-wrap justify-between gap-x-6 gap-y-2.5 pb-10 text-note text-muted">
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        <li>{t('checkout.company')}</li>

        <li>
          <ToDefine what="checkout.companyData" />
        </li>

        <li>
          <ToDefine what="checkout.companyAddress" />
        </li>

        <li>
          <ToDefine what="checkout.companyEmail" />
        </li>
      </ul>

      <Link
        to="/ajuda"
        className="text-text text-link"
      >
        {t('app.contact')}
      </Link>
    </footer>
  )
}

/** The page of the purchase: brand and steps above, the company below. */
export const CheckoutFrame = ({ children, step }: CheckoutFrameProps) => {
  return (
    <div className="relative isolate">
      <Blades pulse={step ?? 0} />

      <PlainHeader>{step !== null && <StepsNav current={step} />}</PlainHeader>

      <main
        id="content"
        className="page pt-6 pb-14 lg:pt-12"
      >
        {children}
      </main>

      <Company />
    </div>
  )
}
