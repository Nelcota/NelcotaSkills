import { Navigate } from '@tanstack/react-router'
import { useState } from 'react'

import { backend, useSession } from '#shared/backend'
import { checkPassword, focusTitle } from '#shared/form'
import { t } from '#shared/i18n'
import { BlockPage } from '#shared/layout'
import { GoOnce } from '#shared/router'

import { readReturnPath } from '../account.service'
import type { LinkPurpose } from '../account.types'
import { type CredentialFields, useCredentials } from '../hooks/use-credentials'
import { AskLink } from './ask-link'
import { LegalLinks } from './legal-links'
import { LinkSent } from './link-sent'
import { SecondStep } from './second-step'
import { SignInForm } from './sign-in-form'

type SignInPageProps = {
  /** The page that asked to sign in. */
  returnTo: string | undefined
}

type Step = 'ask' | 'code' | 'form' | 'sent'

const ASK_TEXTS = {
  'new-password': { title: 'account.forgotHeading', text: 'account.forgotText' },
  'sign-in': { title: 'account.linkHeading', text: 'account.linkText' },
} as const satisfies Record<LinkPurpose, unknown>

type AskFromSignInProps = {
  purpose: LinkPurpose
  fields: CredentialFields
  onBack: () => void
  onSent: () => void
}

const AskFromSignIn = ({ purpose, fields, onBack, onSent }: AskFromSignInProps) => {
  const texts = ASK_TEXTS[purpose]

  return (
    <AskLink
      title={t(texts.title)}
      text={t(texts.text)}
      submitLabel={t('account.receiveLink')}
      purpose={purpose}
      email={fields.typed.email}
      onChangeEmail={fields.changeEmail}
      onSent={onSent}
    >
      <button
        type="button"
        onClick={onBack}
        className="button w-full button-outline"
      >
        {t('ui.back')}
      </button>
    </AskLink>
  )
}

/** Whoever is in goes to the page that asked, or to the skills. */
const ToReturnPage = ({ returnTo }: SignInPageProps) => {
  return (
    <GoOnce>
      <Navigate
        to="/minhas-skills"
        href={readReturnPath(returnTo)}
        replace
      />
    </GoOnce>
  )
}

/** Where the person is, with the focus on the title of each new step. */
const useSteps = () => {
  const [step, setStep] = useState<Step>('form')
  const [purpose, setPurpose] = useState<LinkPurpose>('sign-in')

  const goTo = (next: Step, reason: LinkPurpose = purpose) => {
    setStep(next)
    setPurpose(reason)
    focusTitle()
  }

  return { step, purpose, goTo }
}

/** Sign in, or ask for a link by e-mail. Whoever is in leaves to the page that asked. */
export const SignInPage = ({ returnTo }: SignInPageProps) => {
  const session = useSession()
  const fields = useCredentials(checkPassword)
  const { step, purpose, goTo } = useSteps()

  if (session !== null) {
    return <ToReturnPage returnTo={returnTo} />
  }

  const screens = {
    form: (
      <SignInForm
        fields={fields}
        onAskLink={(reason) => goTo('ask', reason)}
        onLinkSent={() => goTo('sent', 'sign-in')}
        onNeedsCode={() => goTo('code')}
      />
    ),
    ask: (
      <AskFromSignIn
        purpose={purpose}
        fields={fields}
        onBack={() => goTo('form')}
        onSent={() => goTo('sent')}
      />
    ),
    code: (
      <SecondStep
        onCode={(code) => backend.account.signIn({ ...fields.credentials, code })}
        onBack={() => goTo('form')}
      />
    ),
    sent: (
      <LinkSent
        email={fields.credentials.email}
        purpose={purpose}
        onChangeEmail={() => goTo('ask')}
      />
    ),
  } as const

  return (
    <BlockPage
      footer={<LegalLinks />}
      isReady={fields.isComplete || step === 'sent'}
    >
      {screens[step]}
    </BlockPage>
  )
}
