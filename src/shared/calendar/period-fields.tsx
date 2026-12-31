import { useId, useState } from 'react'

import { t } from '#shared/i18n'

import { orderPeriod } from './calendar.service'
import type { Period } from './calendar.types'
import { isTypedWhole, maskDay, readTypedDay, writeDay } from './typed-day'

type DayFieldProps = {
  label: string
  /** Null while the period is not a single day. */
  day: string | null
  onChoose: (day: string) => void
}

/** One day to type. It answers as soon as the date is whole, with nothing to press. */
const DayField = ({ label, day, onChoose }: DayFieldProps) => {
  const id = useId()
  // What is being typed, until it becomes a day.
  const [draft, setDraft] = useState<string | null>(null)

  const isWrong = draft !== null && isTypedWhole(draft) && readTypedDay(draft) === null

  const change = (text: string) => {
    const masked = maskDay(text)
    const typed = readTypedDay(masked)

    setDraft(typed === null ? masked : null)

    if (typed !== null) onChoose(typed)
  }

  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="mb-1.5 block text-note text-muted"
      >
        {label}
      </label>

      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={t('calendar.dayExample')}
        value={draft ?? (day === null ? '' : writeDay(day))}
        aria-invalid={isWrong}
        aria-describedby={isWrong ? `${id}-note` : undefined}
        onFocus={(event) => event.target.select()}
        onBlur={() => setDraft(null)}
        onChange={(event) => change(event.target.value)}
        className={`min-h-12 w-full rounded-box border bg-lift px-3.5 tabular-nums outline-hidden focus-visible:ring-1 focus-visible:ring-current ${isWrong ? 'border-error' : 'border-field-edge focus-visible:border-accent'}`}
      />

      {isWrong && (
        <p
          id={`${id}-note`}
          role="alert"
          className="mt-1.5 text-note text-error"
        >
          {t('calendar.dayWrong')}
        </p>
      )}
    </div>
  )
}

type PeriodFieldsProps = {
  period: Period
  isRange: boolean
  onChoose: (period: Period) => void
}

/** The two ends of the period, to read and to type. */
export const PeriodFields = ({ period, isRange, onChoose }: PeriodFieldsProps) => {
  if (!isRange) {
    return (
      <DayField
        label={t('calendar.day')}
        day={period.from === period.to ? period.from : null}
        onChoose={(day) => onChoose({ from: day, to: day })}
      />
    )
  }

  return (
    <div className="grid grid-cols-2 gap-3">
      <DayField
        label={t('calendar.from')}
        day={period.from}
        onChoose={(day) => onChoose(orderPeriod(day, period.to < day ? day : period.to))}
      />

      <DayField
        label={t('calendar.to')}
        day={period.to}
        onChoose={(day) => onChoose(orderPeriod(period.from > day ? day : period.from, day))}
      />
    </div>
  )
}
