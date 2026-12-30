import { useState } from 'react'

import type { Session } from '#shared/backend'
import { Calendar, isSamePeriod, monthOf, PeriodFields, type Period } from '#shared/calendar'
import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'
import { Icon, Logo, Segments } from '#shared/ui'

import type { ReceiptFilters } from '../hooks/use-receipt-search'
import { useToday } from '../hooks/use-today'
import {
  describePeriod,
  listShortcuts,
  markCharges,
  readLimits,
  readNextCharge,
} from '../receipts.service'
import type { PeriodShortcut } from '../receipts.types'

type ShortcutsProps = {
  shortcuts: readonly PeriodShortcut[]
  period: Period
  onChoose: (period: Period) => void
}

const Shortcuts = ({ shortcuts, period, onChoose }: ShortcutsProps) => {
  return (
    <div className="flex flex-wrap gap-2">
      {shortcuts.map(({ name, period: asked }) => (
        <button
          key={name}
          type="button"
          aria-pressed={isSamePeriod(asked, period)}
          onClick={() => onChoose(asked)}
          className="min-h-11 rounded-pill bg-lift px-4 text-note text-muted hover:text-text aria-pressed:bg-accent-tint aria-pressed:text-text"
        >
          {name}
        </button>
      ))}
    </div>
  )
}

type LegendProps = {
  next: ReturnType<typeof readNextCharge>
}

/** What the marks mean. The one of the next charge also says its day. */
const Legend = ({ next }: LegendProps) => {
  return (
    <ul className="grid gap-2.5 text-note text-muted">
      <li className="flex items-center gap-2.5">
        <span className="grid size-5 place-items-center rounded-check bg-light text-ink">
          <Logo className="size-3" />
        </span>

        {t('billing.legendPaid')}
      </li>

      {next !== null && (
        <li className="flex items-center gap-2.5">
          <span className="grid size-5 place-items-center rounded-check bg-accent text-on-accent">
            <Logo className="size-3" />
          </span>

          {t('billing.legendNext', { day: formatDay(next.day, 'month') })}
        </li>
      )}
    </ul>
  )
}

type PeriodButtonProps = {
  period: Period
  isOpen: boolean
  onToggle: () => void
}

/** On a small screen the calendar waits behind the period it chose. */
const PeriodButton = ({ period, isOpen, onToggle }: PeriodButtonProps) => {
  return (
    <button
      type="button"
      aria-expanded={isOpen}
      onClick={onToggle}
      className="tile flex min-h-14 w-full items-center gap-3 px-5 text-left xl:hidden"
    >
      <Icon
        name="calendar"
        className="size-5 text-muted"
      />

      <span className="flex-1 first-letter:uppercase">{describePeriod(period)}</span>

      <Icon
        name="down"
        className={`size-5 text-muted transition-transform ${isOpen ? 'rotate-180' : ''}`}
      />
    </button>
  )
}

type PeriodChoiceProps = {
  period: Period
  isRange: boolean
  onRange: (isRange: boolean) => void
  onChoose: (period: Period) => void
}

/** Whether a press on the calendar is a day or half of a period, and the same thing to type. */
const PeriodChoice = ({ period, isRange, onRange, onChoose }: PeriodChoiceProps) => {
  return (
    <div className="grid gap-4">
      <Segments
        label={t('billing.choosePeriod')}
        isLabelHidden
        name="receipts-range"
        options={[
          { value: 'day', name: t('billing.oneDay') },
          { value: 'range', name: t('billing.range') },
        ]}
        chosen={isRange ? 'range' : 'day'}
        onChoose={(value) => onRange(value === 'range')}
      />

      <div>
        <PeriodFields
          period={period}
          isRange={isRange}
          onChoose={onChoose}
        />

        <p className="mt-2.5 text-note text-pretty text-muted">
          {t(isRange ? 'billing.rangeHint' : 'billing.dayHint')}
        </p>
      </div>
    </div>
  )
}

/** The month that shows something: the latest charge of the period. */
const firstMonth = ({ receipts }: Session, { from, to }: Period) => {
  const latest = receipts.find(({ paidOn }) => paidOn >= from && paidOn <= to)

  return monthOf(latest?.paidOn ?? to)
}

type ReceiptsCalendarProps = {
  session: Session
  period: Period
  filters: ReceiptFilters
}

/** Chooses the period of the list. On a small screen it opens from a button with the period. */
export const ReceiptsCalendar = ({ session, period, filters }: ReceiptsCalendarProps) => {
  const today = useToday()
  const [month, setMonth] = useState(() => firstMonth(session, period))
  const [isOpen, setIsOpen] = useState(false)
  const [isRange, setIsRange] = useState(false)

  const choose = (next: Period) => {
    setMonth(firstMonth(session, next))
    filters.choosePeriod(next)
  }

  return (
    <section
      aria-label={t('billing.choosePeriod')}
      className="xl:pt-3"
    >
      <PeriodButton
        period={period}
        isOpen={isOpen}
        onToggle={() => setIsOpen(!isOpen)}
      />

      <div className={`max-xl:max-w-form max-xl:pt-6 ${isOpen ? '' : 'max-xl:hidden'}`}>
        <Calendar
          month={month}
          onMonth={setMonth}
          period={period}
          isRange={isRange}
          limits={readLimits(session, today)}
          marks={markCharges(session, today)}
          mark={<Logo className="size-[62%]" />}
          today={today}
          onChoose={filters.choosePeriod}
        />

        <div className="grid gap-6 px-6 pt-7 max-xl:px-1">
          <PeriodChoice
            period={period}
            isRange={isRange}
            onRange={setIsRange}
            onChoose={choose}
          />

          <Shortcuts
            shortcuts={listShortcuts(session.receipts, today)}
            period={period}
            onChoose={choose}
          />

          <Legend next={readNextCharge(session, today)} />
        </div>
      </div>
    </section>
  )
}
