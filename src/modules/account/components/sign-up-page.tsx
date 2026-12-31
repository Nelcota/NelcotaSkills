import { Navigate } from '@tanstack/react-router'
import { useState } from 'react'

import { useSession } from '#shared/backend'
import { checkNewPassword, focusTitle } from '#shared/form'
import { BlockPage, StepsNav } from '#shared/layout'
import { GoOnce, usePlanSearch } from '#shared/router'

import { useCredentials } from '../hooks/use-credentials'
import { AccountCreated } from './account-created'
import { ConfirmEmail } from './confirm-email'
import { Consent } from './consent'
import { ExpiredCode } from './expired-code'
import { SignUpForm } from './sign-up-form'

type Step = 'confirm' | 'expired' | 'form'

/** Who already has an account goes on with the plan chosen beside the price. */
const ToPayment = () => {
  const planSearch = usePlanSearch()

  return (
    <GoOnce>
      <Navigate
        to="/assinar"
        search={planSearch}
        replace
      />
    </GoOnce>
  )
}

/** Sign up, step by step in one block: the form, the code by e-mail and the account created. */
export const SignUpPage = () => {
  const session = useSession()
  const fields = useCredentials(checkNewPassword)
  const [step, setStep] = useState<Step>('form')
  // Tells who has just created the account here from who arrived already signed in.
  const [isJoining, setIsJoining] = useState(false)

  const { email } = fields.credentials

  const goTo = (next: Step) => {
    setStep(next)
    setIsJoining(true)
    focusTitle()
  }

  if (session !== null && !isJoining) {
    return <ToPayment />
  }

  const screens = {
    form: (
      <SignUpForm
        fields={fields}
        onSent={() => goTo('confirm')}
        onGoogle={() => setIsJoining(true)}
      />
    ),
    confirm: (
      <ConfirmEmail
        credentials={fields.credentials}
        onExpired={() => goTo('expired')}
        onChangeEmail={() => goTo('form')}
      />
    ),
    expired: (
      <ExpiredCode
        email={email}
        onSent={() => goTo('confirm')}
      />
    ),
  } as const

  return (
    <BlockPage
      isReady={session !== null || fields.isComplete}
      aside={<StepsNav current={0} />}
      footer={session === null && step === 'form' ? <Consent /> : undefined}
    >
      {session === null ? screens[step] : <AccountCreated />}
    </BlockPage>
  )
}
