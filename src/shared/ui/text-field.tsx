import type { InputHTMLAttributes, ReactNode } from 'react'

import { FieldError, type FieldProblem } from './field-error'
import { useEarlyText } from './use-early-text'

type NativeProps = Pick<
  InputHTMLAttributes<HTMLInputElement>,
  | 'autoCapitalize'
  | 'autoComplete'
  | 'enterKeyHint'
  | 'inputMode'
  | 'maxLength'
  | 'placeholder'
  | 'type'
>

type TextFieldProps = NativeProps & {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  error?: FieldProblem | null
  /** A control inside the field, at its end. */
  trailing?: ReactNode
  /** Something on the same line as the label, at its end. */
  aside?: ReactNode
  className?: string
  /** A rule or a suggestion under the field, while it has no error. */
  hint?: ReactNode
  /** Marks the field without a message of its own, when the one beside it explains. */
  isWrong?: boolean
}

const edgeOf = (hasError: boolean) => {
  return hasError ? 'border-error' : 'border-field-edge focus-visible:border-text'
}

type FieldNoteProps = Pick<TextFieldProps, 'error' | 'hint'> & {
  id: string
}

const FieldNote = ({ id, error = null, hint }: FieldNoteProps) => {
  if (error !== null) {
    return (
      <FieldError
        id={id}
        {...error}
      />
    )
  }

  if (hint === undefined) return null

  return (
    <div
      id={id}
      className="mt-2 text-note text-muted"
    >
      {hint}
    </div>
  )
}

const FieldHead = ({ id, label, aside }: Pick<TextFieldProps, 'aside' | 'id' | 'label'>) => {
  return (
    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
      <label
        htmlFor={id}
        className="font-semibold"
      >
        {label}
      </label>

      {aside}
    </div>
  )
}

/** One labelled text field of the site, with its error under it. */
export const TextField = ({
  id,
  label,
  value,
  onChange,
  error = null,
  trailing,
  aside,
  className = '',
  hint,
  isWrong = false,
  type = 'text',
  ...native
}: TextFieldProps) => {
  const field = useEarlyText<HTMLInputElement>(value, onChange)

  const isMarked = error !== null || isWrong
  const noteId = `${id}-note`

  return (
    <div>
      <FieldHead
        id={id}
        label={label}
        aside={aside}
      />

      <div className="relative">
        <input
          {...native}
          ref={field}
          id={id}
          name={id}
          type={type}
          value={value}
          aria-invalid={isMarked}
          aria-describedby={error === null && hint === undefined ? undefined : noteId}
          onChange={(event) => onChange(event.target.value)}
          className={`min-h-13 w-full rounded-box border well px-4 text-body text-text outline-hidden placeholder:text-muted focus-visible:ring-1 focus-visible:ring-current ${edgeOf(isMarked)} ${className}`}
        />

        {trailing}
      </div>

      <FieldNote
        id={noteId}
        error={error}
        hint={hint}
      />
    </div>
  )
}
