import { checkEmail, suggestEmail } from '#shared/form'
import { t } from '#shared/i18n'
import { type FieldProblem, Icon, Sentence, TextField } from '#shared/ui'

type EmailFieldProps = {
  id: string
  value: string
  onChange: (value: string) => void
  error: FieldProblem | null
  /** Marks the field when the message beside another one is about both. */
  isWrong?: boolean
}

type SuggestionProps = {
  email: string
  onAccept: () => void
}

const Suggestion = ({ email, onAccept }: SuggestionProps) => {
  return (
    <output className="block">
      <Sentence
        text={t('account.didYouMean', { email })}
        part={email}
      >
        <button
          type="button"
          onClick={onAccept}
          className="font-semibold wrap-anywhere text-text text-link"
        >
          {email}
        </button>
      </Sentence>
    </output>
  )
}

/** The e-mail of an account, with a check when it is whole and a suggestion for a common slip. */
export const EmailField = ({
  id,
  value,
  onChange,
  error,
  isWrong = false,
}: EmailFieldProps) => {
  const suggestion = suggestEmail(value)
  const isGood = error === null && !isWrong && suggestion === null && checkEmail(value) === null

  return (
    <TextField
      id={id}
      label={t('account.email')}
      type="email"
      autoComplete="email"
      placeholder={t('account.emailPlaceholder')}
      value={value}
      onChange={onChange}
      error={error}
      isWrong={isWrong}
      className="pr-12"
      hint={
        suggestion === null ? undefined : (
          <Suggestion
            email={suggestion}
            onAccept={() => onChange(suggestion)}
          />
        )
      }
      trailing={
        isGood && (
          <Icon
            name="check"
            className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2"
          />
        )
      }
    />
  )
}
