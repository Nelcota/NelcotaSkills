import type { ReactNode } from 'react'

import { t } from '#shared/i18n'
import { BusyButton } from '#shared/ui'

import type { LinkPurpose } from '../account.types'
import { useLinkRequest } from '../hooks/use-link-request'
import { EmailField } from './email-field'
import { LinkFailure } from './link-failure'
import { StepHeading } from './step-heading'

type AskLinkProps = {
  title: string
  text: string
  submitLabel: string
  purpose: LinkPurpose
  email: string
  onChangeEmail: (email: string) => void
  onSent: () => void
  /** The other way out, under the button. */
  children: ReactNode
}

/** Asks the address a link should go to. */
export const AskLink = (props: AskLinkProps) => {
  const { email, purpose, onSent } = props

  const { problem, isBusy, error, submit, clearProblem } = useLinkRequest({
    email,
    purpose,
    onSent,
  })

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      className="grid animate-enter gap-4.5"
    >
      <StepHeading title={props.title}>{props.text}</StepHeading>

      <EmailField
        id="email"
        value={email}
        error={problem}
        onChange={(value) => {
          clearProblem()
          props.onChangeEmail(value)
        }}
      />

      <BusyButton
        isBusy={isBusy}
        busyLabel={t('account.sending')}
        className="button w-full button-light"
      >
        {props.submitLabel}
      </BusyButton>

      <LinkFailure error={error} />

      {props.children}
    </form>
  )
}
