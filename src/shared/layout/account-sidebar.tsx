import { Link, useLocation } from '@tanstack/react-router'
import { useRef } from 'react'

import type { Account } from '#shared/backend'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { AccountAvatar } from './account-avatar'
import { BrandLink } from './brand-link'
import { SkillSearch } from './skill-search'
import { useSignOut } from './use-sign-out'
import { useSlidingMark } from './use-sliding-mark'

export const MENU_ID = 'account-menu'

const ROW =
  'flex w-full items-center side-row text-muted hover:bg-raised hover:text-text max-lg:aria-[current=page]:bg-accent-tint aria-[current=page]:text-text aria-[current=page]:*:[svg]:text-accent'

/** Leaving is said in red, wherever it is. */
const LEAVE = ROW.replace('text-muted', 'text-danger').replace('hover:text-text', '')

const ICON = 'size-5 shrink-0'

const LIBRARY = [
  { to: '/minhas-skills', search: {}, icon: 'home', name: 'app.mySkills' },
  {
    to: '/minhas-skills',
    search: { ver: 'favoritas' },
    icon: 'star',
    name: 'library.favorites',
  },
  {
    to: '/minhas-skills',
    search: { ver: 'novidades' },
    icon: 'bell',
    name: 'library.whatsNew',
  },
] as const

const ACCOUNT = [
  { to: '/assinatura', search: {}, icon: 'card', name: 'app.subscription' },
  { to: '/assinatura/recibos', search: {}, icon: 'receipt', name: 'billing.receipts' },
  { to: '/assinatura/contrato', search: {}, icon: 'contract', name: 'billing.contract' },
] as const

type MenuGroupProps = {
  title: string
  items: typeof LIBRARY | typeof ACCOUNT
  onChoose: () => void
}

const MenuGroup = ({ title, items, onChoose }: MenuGroupProps) => {
  const isSkillOpen = useLocation({ select: ({ search }) => search.skill !== undefined })

  return (
    <section>
      <h2 className="mb-1.5 px-2.5 text-note text-muted">{title}</h2>

      {items.map(({ to, search, icon, name }) => (
        <Link
          key={name}
          to={to}
          search={search}
          // Filters are not another page. The page of a skill belongs to "Minhas skills", and to no other view of the list.
          // The views share one prerendered page, which cannot know which one the address asks for: with
          // includeHash the router lights none until React is there.
          activeOptions={{
            exact: true,
            includeHash: to === '/minhas-skills',
            includeSearch: to === '/minhas-skills' && !(isSkillOpen && name === 'app.mySkills'),
          }}
          onClick={onChoose}
          className={ROW}
        >
          <Icon
            name={icon}
            className={ICON}
          />

          {t(name)}
        </Link>
      ))}
    </section>
  )
}

type MenuFootProps = {
  account: Account | undefined
  onChoose: () => void
}

type PersonLinkProps = {
  account: Account
  onChoose: () => void
}

const PersonLink = ({ account, onChoose }: PersonLinkProps) => {
  return (
    <Link
      to="/configuracoes"
      onClick={onChoose}
      className={`${ROW} mb-1.5 h-14 text-text`}
    >
      <AccountAvatar account={account} />

      <span className="min-w-0">
        <span className="block truncate">{account.name ?? account.email}</span>
        <span className="block text-note text-muted">{t('app.settings')}</span>
      </span>
    </Link>
  )
}

/** On a phone the person is the last thing of the sheet. A computer has them in `RailFoot`. */
const MenuFoot = ({ account, onChoose }: MenuFootProps) => {
  const signOut = useSignOut()

  return (
    <div className="mt-auto lg:hidden">
      {account !== undefined && (
        <PersonLink
          account={account}
          onChoose={onChoose}
        />
      )}

      <Link
        to="/ajuda"
        onClick={onChoose}
        className={ROW}
      >
        <Icon
          name="question"
          className={ICON}
        />

        {t('app.help')}
      </Link>

      <button
        type="button"
        onClick={() => void signOut()}
        className={LEAVE}
      >
        <Icon
          name="power"
          className={ICON}
        />

        {t('app.signOut')}
      </button>
    </div>
  )
}

type AccountSidebarProps = {
  /** Unknown while the page finds out who is signed in. */
  account: Account | undefined
}

/**
 * The menu of the customer's area: a column from lg on, and behind a button on a phone. There it is
 * a popover, so Escape, a tap outside and the way the focus returns come from the browser.
 */
export const AccountSidebar = ({ account }: AccountSidebarProps) => {
  const menu = useRef<HTMLElement>(null)

  useSlidingMark(menu)

  const close = () => {
    if (menu.current?.matches(':popover-open') === true) menu.current.hidePopover()
  }

  return (
    <header className="side-frame print:hidden">
      <BrandLink to="/minhas-skills" />

      <button
        type="button"
        popoverTarget={MENU_ID}
        aria-label={t('app.menu')}
        className="-mr-2.5 grid size-11 place-items-center rounded-row lg:hidden"
      >
        <Icon
          name="menu"
          className="size-6"
        />
      </button>

      <nav
        ref={menu}
        id={MENU_ID}
        popover="auto"
        aria-label={t('app.accountNavigation')}
        className="side-menu"
      >
        <SkillSearch onDone={close} />

        <MenuGroup
          title={t('app.library')}
          items={LIBRARY}
          onChoose={close}
        />

        <MenuGroup
          title={t('app.accountColumn')}
          items={ACCOUNT}
          onChoose={close}
        />

        <MenuFoot
          account={account}
          onChoose={close}
        />
      </nav>
    </header>
  )
}
