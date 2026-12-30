import type { Account } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, Icon, PasswordField, RichText, ToDefine } from '#shared/ui'

import { useDeleteAccount } from '../hooks/use-delete-account'
import { DataSection } from './data-section'

const Consequences = () => {
  const items = [
    { id: 'access', content: t('yourData.loseAccess') },
    {
      id: 'receipts',
      content: (
        <RichText
          message="yourData.receiptsKept"
          parts={{ term: <ToDefine what="yourData.receiptsKeptTerm" /> }}
        />
      ),
    },
    { id: 'free', content: t('yourData.freeStay') },
  ]

  return (
    <ul className="grid gap-2.5">
      {items.map(({ id, content }) => (
        <li
          key={id}
          className="flex gap-3"
        >
          <Icon
            name="check"
            className="mt-1 size-4.5 shrink-0 text-info"
          />

          <span>{content}</span>
        </li>
      ))}
    </ul>
  )
}

type DeleteAccountProps = {
  account: Account
  onKeep: () => void
  onLeaving: (isLeaving: boolean) => void
}

const submitLabel = (hasPassword: boolean, hasFailed: boolean) => {
  if (hasFailed) return t('ui.retry')

  return t(hasPassword ? 'yourData.delete' : 'yourData.googleConfirm')
}

type ProofProps = {
  form: ReturnType<typeof useDeleteAccount>
  hasPassword: boolean
}

const Proof = ({ form, hasPassword }: ProofProps) => {
  if (!hasPassword) return <p className="text-muted">{t('yourData.googleText')}</p>

  return (
    <div className="max-w-100">
      <PasswordField
        id="delete-password"
        label={t('yourData.password')}
        autoComplete="current-password"
        value={form.password}
        onChange={form.change}
        error={form.problem}
      />
    </div>
  )
}

/** What deleting means, and the proof that it is the owner who asks. */
export const DeleteAccount = ({ account, onKeep, onLeaving }: DeleteAccountProps) => {
  const { hasPassword } = account

  const form = useDeleteAccount({ hasPassword, onLeaving })

  const hasFailed = form.error === 'offline' || form.error === 'unavailable'

  return (
    <DataSection>
      <Consequences />

      <form
        noValidate
        onSubmit={(event) => void form.submit(event)}
        className="mt-6 grid gap-6"
      >
        <Proof
          form={form}
          hasPassword={hasPassword}
        />

        <FailureNotice
          error={form.error}
          title={t('yourData.deleteFailed')}
          reassurance={t('yourData.deleteSafe')}
        />

        <div className="flex gap-3 max-md:flex-col-reverse">
          <button
            type="button"
            onClick={onKeep}
            className="button button-light"
          >
            {t('yourData.keep')}
          </button>

          <BusyButton
            isBusy={form.isBusy}
            busyLabel={t('yourData.deleting')}
            className="button button-danger"
          >
            {submitLabel(hasPassword, hasFailed)}
          </BusyButton>
        </div>
      </form>
    </DataSection>
  )
}
