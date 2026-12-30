import { Link, useLocation } from '@tanstack/react-router'
import { useRef } from 'react'

import type { Account } from '#shared/backend'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { AccountAvatar } from './account-avatar'
import { useSignOut } from './use-sign-out'

const MENU_ID = 'user-menu'

const ROW = 'flex w-full items-center gap-2.5 rounded-row px-2.5 min-h-11 lg:min-h-10'

type UserRowsProps = {
  onChoose: () => void
}

const UserRows = ({ onChoose }: UserRowsProps) => {
  const signOut = useSignOut()

  return (
    <>
      <Link
        to="/configuracoes"
        onClick={onChoose}
        className={`${ROW} hover:bg-selected`}
      >
        <Icon
          name="settings"
          className="size-5"
        />

        {t('app.settings')}
      </Link>

      <Link
        to="/ajuda"
        onClick={onChoose}
        className={`${ROW} hover:bg-selected`}
      >
        <Icon
          name="question"
          className="size-5"
        />

        {t('app.help')}
      </Link>

      <button
        type="button"
        onClick={() => void signOut()}
        className={`${ROW} text-danger hover:bg-selected`}
      >
        <Icon
          name="power"
          className="size-5"
        />

        {t('app.signOut')}
      </button>
    </>
  )
}

type UserMenuProps = {
  account: Account
}

/** Who is signed in, as two letters. They open what is about the person. */
export const UserMenu = ({ account }: UserMenuProps) => {
  const menu = useRef<HTMLDivElement>(null)
  const isHere = useLocation({
    select: ({ pathname }) => pathname === '/configuracoes' || pathname === '/seus-dados',
  })

  const { name, email } = account
  const shown = name ?? email

  return (
    <>
      <button
        type="button"
        popoverTarget={MENU_ID}
        aria-label={t('app.userMenu', { name: shown })}
        className={`grid size-11 place-items-center rounded-pill hover:bg-raised ${isHere ? 'bg-accent-tint' : ''}`}
      >
        <AccountAvatar account={account} />
      </button>

      <div
        ref={menu}
        id={MENU_ID}
        popover="auto"
        className="lit-edge side-user-menu rounded-box bg-raised p-1.5 text-text"
      >
        <p className="px-2.5 pt-1.5 pb-2">
          {name !== null && <span className="block truncate">{name}</span>}
          <span className="block truncate text-note text-muted">{email}</span>
        </p>

        <UserRows onChoose={() => menu.current?.hidePopover()} />
      </div>
    </>
  )
}
