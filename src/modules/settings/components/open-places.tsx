import { type RefObject, useRef, useState } from 'react'

import { type Access, backend, useAction } from '#shared/backend'
import { FailureNotice, focusNeighbor } from '#shared/form'
import { formatDay } from '#shared/format'
import { t } from '#shared/i18n'
import { BusyButton } from '#shared/ui'

import { AccessLogo } from './access-logo'
import { SettingsSection } from './settings-section'

type PlaceProps = {
  access: Access
  onLeft: () => void
}

const LEAVE = 'button button-small button-danger'

/** One browser where the account is open. This one leaves by "Sair", in the menu. */
const Place = ({ access, onLeft }: PlaceProps) => {
  const { id, place, isCurrent, lastSeenOn } = access

  const { isBusy, error, run } = useAction()

  const leave = async () => {
    const outcome = await run(() => backend.account.leaveAccess(id))

    if (outcome.ok) onLeft()
  }

  return (
    <li>
      <div className="flex min-h-13 items-center gap-4.5">
        <AccessLogo access={access} />

        <p className="min-w-0 flex-1">
          <span className="block wrap-anywhere">{place}</span>

          <span className={`block text-note ${isCurrent ? 'text-good' : 'text-muted'}`}>
            {isCurrent
              ? t('settings.here')
              : t('settings.lastSeen', { day: formatDay(lastSeenOn, 'month') })}
          </span>
        </p>

        {!isCurrent && (
          <BusyButton
            type="button"
            isBusy={isBusy}
            busyLabel={t('settings.leaving')}
            onClick={() => void leave()}
            className={LEAVE}
          >
            {t('settings.leave')}
            <span className="sr-only">{place}</span>
          </BusyButton>
        )}
      </div>

      <FailureNotice
        error={error}
        title={t('settings.leaveFailed')}
      />
    </li>
  )
}

/** The rest waits for a press, so that the list never takes over the page. */
const MAX_SHOWN = 3

/** The buttons of the list, or the list itself once this is the only browser left. */
const findButtons = (list: HTMLElement | null) => {
  const buttons = list?.querySelectorAll<HTMLElement>('button') ?? []

  return buttons.length > 0 || list === null ? buttons : [list]
}

type PlaceListProps = OpenPlacesProps & {
  ref: RefObject<HTMLUListElement | null>
}

const PlaceList = ({ ref, accesses }: PlaceListProps) => {
  const others = accesses.filter(({ isCurrent }) => !isCurrent)

  return (
    <ul
      ref={ref}
      tabIndex={-1}
      data-landing=""
      className="grid gap-3.5"
    >
      {accesses.map((access) => (
        <Place
          key={access.id}
          access={access}
          onLeft={() => focusNeighbor(() => findButtons(ref.current), others.indexOf(access))}
        />
      ))}
    </ul>
  )
}

type OpenPlacesProps = {
  accesses: readonly Access[]
}

const LeaveOthers = ({ onLeft }: Pick<PlaceProps, 'onLeft'>) => {
  const { isBusy, error, run } = useAction()

  const leave = async () => {
    const outcome = await run(backend.account.leaveOthers)

    if (outcome.ok) onLeft()
  }

  return (
    <>
      <BusyButton
        type="button"
        isBusy={isBusy}
        busyLabel={t('settings.leaving')}
        onClick={() => void leave()}
        className={LEAVE}
      >
        {t('settings.leaveOthers')}
      </BusyButton>

      <FailureNotice
        error={error}
        title={t('settings.leaveFailed')}
      />
    </>
  )
}

/** Where the account is open, so a forgotten computer can be left from here. */
export const OpenPlaces = ({ accesses }: OpenPlacesProps) => {
  const list = useRef<HTMLUListElement>(null)
  const [isWhole, setIsWhole] = useState(false)

  if (accesses.length === 0) return null

  const shown = isWhole ? accesses : accesses.slice(0, MAX_SHOWN)
  const hidden = accesses.length - shown.length
  const others = accesses.filter(({ isCurrent }) => !isCurrent)

  const focusButton = (index: number) => focusNeighbor(() => findButtons(list.current), index)

  const showAll = () => {
    setIsWhole(true)
    // The first of the ones that were hidden. This browser has no button.
    focusButton(MAX_SHOWN - 1)
  }

  return (
    <SettingsSection title={t('settings.places')}>
      <PlaceList
        ref={list}
        accesses={shown}
      />

      <output className="sr-only">
        {t(others.length === 0 ? 'settings.onlyHere' : 'settings.placesOpen', {
          count: accesses.length,
        })}
      </output>

      <div className="mt-5 flex flex-wrap gap-3 empty:hidden">
        {hidden > 0 && (
          <button
            type="button"
            onClick={showAll}
            className="button button-small button-outline"
          >
            {t('settings.placesMore', { count: String(hidden) })}
          </button>
        )}

        {others.length > 1 && <LeaveOthers onLeft={() => focusButton(0)} />}
      </div>
    </SettingsSection>
  )
}
