import { t } from '#shared/i18n'
import { BusyButton, Notice, TextField } from '#shared/ui'

import type { HelpForm } from '../hooks/use-help-form'
import { MessageField } from './message-field'

type SendFailureProps = {
  isOffline: boolean
}

const SendFailure = ({ isOffline }: SendFailureProps) => {
  return (
    <Notice title={t(isOffline ? 'ui.offlineTitle' : 'help.failed')}>
      {t(isOffline ? 'help.offlineHint' : 'help.failedHint')}
    </Notice>
  )
}

type MessageFormProps = {
  form: HelpForm
}

/** The message to the company. Whoever is signed in does not type the address. */
export const MessageForm = ({ form }: MessageFormProps) => {
  const { session, draft, problems, isBusy, error, change, submit } = form

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      className="tile grid gap-6 p-6 lg:p-9"
    >
      {session === null && (
        <TextField
          id="email"
          type="email"
          label={t('help.email')}
          placeholder={t('help.emailPlaceholder')}
          autoComplete="email"
          value={draft.email}
          onChange={(email) => change({ email })}
          error={problems.email ?? null}
        />
      )}

      <MessageField
        value={draft.message}
        onChange={(message) => change({ message })}
        error={problems.message ?? null}
      />

      {error !== null && <SendFailure isOffline={error === 'offline'} />}

      <div className="flex items-center gap-x-6 gap-y-3 max-md:flex-col max-md:items-stretch">
        <BusyButton
          isBusy={isBusy}
          busyLabel={t('ui.sending')}
          className="button px-8 button-light"
        >
          {t(error === null ? 'help.send' : 'ui.retry')}
        </BusyButton>

        <p className="text-note text-muted max-md:text-center">{t('help.answerNote')}</p>
      </div>
    </form>
  )
}
