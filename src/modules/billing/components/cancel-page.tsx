import { Navigate } from '@tanstack/react-router'
import { useState } from 'react'

import type { Session } from '#shared/backend'
import { t } from '#shared/i18n'
import { AccountPage } from '#shared/layout'
import { GoOnce } from '#shared/router'

import { canAskRefund, readPlanState } from '../billing.service'
import { useToday } from '../hooks/use-today'
import { CancelForm } from './cancel-form'
import { TaskBlock } from './task-block'

// One element for good: Navigate goes again whenever its props change, and a render while the
// subscription loads would make new ones.
const TO_BILLING = (
  <GoOnce>
    <Navigate
      to="/assinatura"
      replace
    />
  </GoOnce>
)

type CancelProps = {
  session: Session
}

const canLeave = (session: Session, today: string) => {
  const state = readPlanState(session, today)

  if (state === 'active' || state === 'past-due') return true

  return session.subscription !== null && canAskRefund(session.subscription, today)
}

const Cancel = ({ session }: CancelProps) => {
  // As it was on arrival: once canceled, the page stays still until it goes back.
  const [initial] = useState(session)

  const today = useToday()

  if (initial.subscription === null || !canLeave(initial, today)) {
    return TO_BILLING
  }

  return (
    <TaskBlock
      isWide
      title={t('billing.cancelTitle')}
    >
      <CancelForm
        session={initial}
        subscription={initial.subscription}
        today={today}
      />
    </TaskBlock>
  )
}

export const CancelPage = () => {
  return <AccountPage isFull>{(session) => <Cancel session={session} />}</AccountPage>
}
