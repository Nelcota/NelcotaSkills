import { useState } from 'react'

import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, Icon, TextField } from '#shared/ui'

import { useNameForm } from '../hooks/use-name-form'

const MAX_NAME = 80
const EDIT_ID = 'edit-name'
const FIELD_ID = 'profile-name'

const later = (id: string) => {
  requestAnimationFrame(() => document.getElementById(id)?.focus())
}

type NameFormProps = {
  saved: string
  onClose: () => void
}

const NameForm = ({ saved, onClose }: NameFormProps) => {
  const form = useNameForm(saved, onClose)

  return (
    <form
      noValidate
      onSubmit={(event) => void form.submit(event)}
      className="mb-4 grid max-w-form gap-4"
    >
      <TextField
        id={FIELD_ID}
        label={t('settings.name')}
        autoComplete="name"
        maxLength={MAX_NAME}
        value={form.name}
        error={form.problem}
        onChange={form.change}
      />

      <div className="flex flex-wrap gap-3">
        <BusyButton
          isBusy={form.isBusy}
          busyLabel={t('settings.saving')}
          className="button button-small button-light"
        >
          {t('settings.save')}
        </BusyButton>

        <button
          type="button"
          onClick={onClose}
          className="button button-small button-outline"
        >
          {t('ui.cancel')}
        </button>
      </div>

      <FailureNotice
        error={form.error}
        title={t('settings.failed')}
        reassurance={t('settings.nameSafe')}
      />
    </form>
  )
}

type NameEditorProps = {
  name: string | null
}

/** The name, large, edited where it is read. */
export const NameEditor = ({ name }: NameEditorProps) => {
  const [isOpen, setIsOpen] = useState(false)

  const toggle = (next: boolean) => {
    setIsOpen(next)
    later(next ? FIELD_ID : EDIT_ID)
  }

  if (isOpen) {
    return (
      <NameForm
        saved={name ?? ''}
        onClose={() => toggle(false)}
      />
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="text-heading wrap-anywhere">{name ?? t('settings.noName')}</p>

      <button
        id={EDIT_ID}
        type="button"
        onClick={() => toggle(true)}
        className="button button-small button-outline"
      >
        <Icon
          name="contract"
          className="size-4.5"
        />

        {t(name === null ? 'settings.addName' : 'settings.editName')}
      </button>
    </div>
  )
}
