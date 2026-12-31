import { t } from '#shared/i18n'
import { FieldError, type FieldProblem, useEarlyText } from '#shared/ui'

const ID = 'message'
const ERROR_ID = 'message-error'
const HINT_ID = 'message-hint'

type MessageFieldProps = {
  value: string
  onChange: (message: string) => void
  error: FieldProblem | null
}

/** The message itself, with what never to put in it. */
export const MessageField = ({ value, onChange, error }: MessageFieldProps) => {
  const field = useEarlyText<HTMLTextAreaElement>(value, onChange)

  const hasError = error !== null
  const edge = hasError ? 'border-error' : 'border-field-edge focus-visible:border-text'

  return (
    <div>
      <label
        htmlFor={ID}
        className="mb-2 block font-semibold"
      >
        {t('help.message')}
      </label>

      <textarea
        ref={field}
        id={ID}
        name={ID}
        rows={6}
        value={value}
        placeholder={t('help.messagePlaceholder')}
        aria-invalid={hasError}
        aria-describedby={hasError ? `${ERROR_ID} ${HINT_ID}` : HINT_ID}
        onChange={(event) => onChange(event.target.value)}
        className={`block min-h-40 w-full resize-y rounded-box border well px-4 py-3.5 text-body text-text outline-hidden placeholder:text-muted focus-visible:ring-1 focus-visible:ring-current ${edge}`}
      />

      {hasError && (
        <FieldError
          id={ERROR_ID}
          {...error}
        />
      )}

      <p
        id={HINT_ID}
        className="mt-2.5 text-note text-muted"
      >
        {t('help.safety')}
      </p>
    </div>
  )
}
