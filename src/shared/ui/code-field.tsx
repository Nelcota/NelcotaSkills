import { FieldError, type FieldProblem } from './field-error'

const LENGTH = 6

type CodeFieldProps = {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  error: FieldProblem | null
  /** Inside a block with more to it. */
  isSmall?: boolean
}

const cellStyle = (isFilled: boolean, isNext: boolean, hasError: boolean) => {
  if (hasError) return 'border-error'

  if (isNext) return 'border-field-edge group-focus-within:border-accent'

  return isFilled ? 'border-text' : 'border-field-edge'
}

type PlacesProps = {
  value: string
  hasError: boolean
  isSmall: boolean
}

const Places = ({ value, hasError, isSmall }: PlacesProps) => {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-6 gap-2 lg:gap-2.5"
    >
      {Array.from({ length: LENGTH }, (_, index) => {
        const digit = value[index]

        return (
          <span
            key={index}
            className={`grid place-items-center rounded-box border well text-task transition-colors ${isSmall ? 'h-13' : 'h-16 lg:h-18'} ${cellStyle(digit !== undefined, index === value.length, hasError)}`}
          >
            {digit !== undefined && <span className="animate-enter">{digit}</span>}
          </span>
        )
      })}
    </div>
  )
}

/** One field drawn as six places. The real input lies over them, so pasting and autofill work. */
export const CodeField = ({
  id,
  label,
  value,
  onChange,
  error,
  isSmall = false,
}: CodeFieldProps) => {
  const noteId = `${id}-note`

  return (
    <div>
      <label
        htmlFor={id}
        className={`mb-3 block text-muted ${isSmall ? '' : 'text-center'}`}
      >
        {label}
      </label>

      <div className="group relative">
        <Places
          value={value}
          hasError={error !== null}
          isSmall={isSmall}
        />

        <input
          id={id}
          name={id}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={value}
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : noteId}
          onChange={(event) => onChange(event.target.value)}
          className="absolute inset-0 size-full cursor-text rounded-box text-transparent caret-transparent outline-hidden selection:bg-transparent"
        />
      </div>

      {error !== null && (
        <FieldError
          id={noteId}
          {...error}
        />
      )}
    </div>
  )
}
