import { FailureNotice, suggestEmail } from '#shared/form'
import { t } from '#shared/i18n'
import { PasswordField, Sentence, TextField } from '#shared/ui'

import type { ChangeEmail } from '../hooks/use-change-email'
import { type PasswordLink, usePasswordLink } from '../hooks/use-password-link'
import { AsideSection } from './aside-section'
import { LinkAnswer } from './link-answer'
import { TaskButtons } from './task-buttons'

type EmailFormProps = {
  current: string
  form: ChangeEmail
}

const NewEmailField = ({ form }: Pick<EmailFormProps, 'form'>) => {
  const suggestion = suggestEmail(form.email)

  return (
    <TextField
      id="new-email"
      label={t('billing.emailNew')}
      type="email"
      autoComplete="email"
      placeholder={t('billing.emailPlaceholder')}
      value={form.email}
      onChange={(value) => form.change('email', value)}
      error={form.problems.email}
      hint={
        suggestion === null ? undefined : (
          <output>
            <Sentence
              text={t('billing.didYouMean', { email: suggestion })}
              part={suggestion}
            >
              <button
                type="button"
                onClick={() => form.change('email', suggestion)}
                className="font-semibold wrap-anywhere text-text text-link"
              >
                {suggestion}
              </button>
            </Sentence>
          </output>
        )
      }
    />
  )
}

type PasswordPartProps = Pick<EmailFormProps, 'form'> & {
  link: PasswordLink
}

const PasswordPart = ({ form, link }: PasswordPartProps) => {
  return (
    <div>
      <PasswordField
        id="current-password"
        label={t('billing.password')}
        autoComplete="current-password"
        value={form.password}
        onChange={(value) => form.change('password', value)}
        error={form.problems.password}
        hint={t('billing.passwordHint')}
        aside={
          !link.isSent && (
            <button
              type="button"
              onClick={link.send}
              className="-my-2.5 min-h-11 text-link"
            >
              {t(link.isBusy ? 'ui.sending' : 'billing.forgot')}
            </button>
          )
        }
      />

      <LinkAnswer
        link={link}
        text={t('billing.forgotSent')}
      />
    </div>
  )
}

/** The new address, and the password to be sure it is the owner who asks. */
export const EmailForm = ({ current, form }: EmailFormProps) => {
  const link = usePasswordLink(current)

  const hasFailed = form.error === 'offline' || form.error === 'unavailable'

  return (
    <>
      <AsideSection
        title={t('billing.emailNow')}
        className="xl:order-last"
      >
        <p className="text-task wrap-anywhere">{current}</p>
      </AsideSection>

      <form
        noValidate
        onSubmit={(event) => void form.submit(event)}
        className="tile grid gap-5.5 p-6 xl:col-span-2"
      >
        <NewEmailField form={form} />

        <PasswordPart
          form={form}
          link={link}
        />

        <FailureNotice
          error={form.error ?? link.error}
          title={t('billing.failedTitle')}
        />

        <TaskButtons
          isBusy={form.isBusy}
          busyLabel={t('billing.sending')}
        >
          {t(hasFailed ? 'ui.retry' : 'billing.sendLink')}
        </TaskButtons>
      </form>
    </>
  )
}
