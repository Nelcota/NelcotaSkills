import { useState, type ReactNode } from 'react'

import { t } from '#shared/i18n'

import type { FieldProblem } from './field-error'
import { Icon } from './icon'
import { TextField } from './text-field'

type PasswordFieldProps = {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete: 'current-password' | 'new-password'
  error?: FieldProblem | null
  aside?: ReactNode
  /** A rule under the field, while it has no error. */
  hint?: ReactNode
}

/** A password with a button that shows what was typed. */
export const PasswordField = (props: PasswordFieldProps) => {
  const [isVisible, setIsVisible] = useState(false)

  return (
    <TextField
      enterKeyHint="go"
      {...props}
      type={isVisible ? 'text' : 'password'}
      className="pr-[min(8rem,45%)]"
      trailing={
        <button
          type="button"
          aria-pressed={isVisible}
          onClick={() => setIsVisible((current) => !current)}
          className="absolute inset-y-1 right-1 flex items-center gap-2 rounded-row px-3 font-semibold"
        >
          <Icon
            name={isVisible ? 'eye' : 'eyeClosed'}
            className="size-5"
          />

          {t(isVisible ? 'ui.hide' : 'ui.show')}
        </button>
      }
    />
  )
}
