import { Link, useRouterState } from '@tanstack/react-router'
import type { MouseEvent, ReactNode } from 'react'

import { REPOSITORY_URL } from '#contract'
import { t, type TranslationKey } from '#shared/i18n'
import { type HomeSection, sectionLink } from '#shared/router'
import { BrandMark, dialogCommand, Logo } from '#shared/ui'

import { NavMenu } from './nav-menu'
import { useActiveSection } from './use-active-section'

type Section = {
  id: HomeSection
  label: TranslationKey
}

const SECTIONS: readonly Section[] = [
  { id: 'skills', label: 'app.catalogLink' },
  { id: 'antes-e-depois', label: 'app.examplesLink' },
  { id: 'como-usar', label: 'app.howToLink' },
  { id: 'duvidas', label: 'app.questionsLink' },
]

const SECTION_IDS = SECTIONS.map((section) => section.id)

const MENU_ID = 'site-menu'

/** Closes the phone menu when the click came from inside it; the link itself does the rest. */
const closeMenu = (event: MouseEvent<HTMLElement>) => {
  event.currentTarget.closest('dialog')?.close()
}

/** The root's scroll-behavior makes it glide, or jump for visitors who asked for less motion. */
const scrollToTop = () => {
  window.scrollTo({ top: 0 })
}

/**
 * The logo leads home. On the home page it glides back to the top instead of doing nothing, and
 * drops a section from the address; the router stays out of that scroll, which would jump.
 */
const Brand = () => {
  const isHome = useRouterState({ select: (state) => state.location.pathname === '/' })

  const onClick = (event: MouseEvent<HTMLElement>) => {
    closeMenu(event)

    if (isHome) scrollToTop()
  }

  return (
    <Link
      to="/"
      resetScroll={!isHome}
      onClick={onClick}
      className="flex shrink-0 items-center gap-2.5 text-headline tracking-tight text-text"
    >
      <Logo className="size-7" />

      {t('app.name')}
    </Link>
  )
}

type MenuSlotProps = {
  /** What the Skills item drops under the bar. Without it, Skills is a plain link. */
  menu?: ReactNode
}

type NavItemProps = MenuSlotProps & {
  section: Section
  active: string | null
}

const NavItem = ({ section, active, menu }: NavItemProps) => {
  const isActive = active === section.id

  if (section.id === 'skills' && menu !== undefined) {
    return (
      <NavMenu
        label={t(section.label)}
        isActive={isActive}
      >
        {menu}
      </NavMenu>
    )
  }

  return (
    <li>
      <Link
        {...sectionLink(section.id)}
        data-active={isActive || undefined}
        className="flex h-full items-center px-4 font-medium text-text-muted transition-colors hover:text-text data-active:text-text"
      >
        {t(section.label)}
      </Link>
    </li>
  )
}

/** One item per section. The current one is lit. */
const NavLinks = ({ menu }: MenuSlotProps) => {
  // The page the router has finished loading: its sections are in the document by then.
  const pathname = useRouterState({
    select: (state) => state.resolvedLocation?.pathname ?? state.location.pathname,
  })
  const active = useActiveSection(SECTION_IDS, pathname)

  return (
    <ul className="flex h-full text-label whitespace-nowrap max-lg:hidden">
      {SECTIONS.map((section) => (
        <NavItem
          key={section.id}
          section={section}
          active={active}
          menu={menu}
        />
      ))}
    </ul>
  )
}

const MenuRows = () => {
  return (
    <ul className="flex flex-col">
      {SECTIONS.map((section, index) => (
        <li
          key={section.id}
          className="border-b border-line"
        >
          <Link
            {...sectionLink(section.id)}
            onClick={closeMenu}
            className="flex h-18 items-center justify-between text-subtitle text-text transition-colors active:text-text-muted"
          >
            {t(section.label)}

            <span className="font-mono text-note text-text-muted">
              {String(index + 1).padStart(2, '0')}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/**
 * The phone menu: a modal dialog over the whole screen, one large row per section. Modal, so the
 * page hidden behind it is inert and the focus stays in the menu; the browser closes it on Escape.
 */
const PhoneMenu = () => {
  return (
    <dialog
      id={MENU_ID}
      aria-label={t('app.menu')}
      closedby="any"
      className="fixed inset-0 m-0 size-full max-h-none max-w-none border-0 bg-card p-0 text-text dialog-fade"
    >
      <nav
        aria-label={t('app.primaryNavigation')}
        className="flex h-full flex-col px-gutter pb-6"
      >
        <div className="flex h-16 items-stretch border-b border-line">
          <div className="flex grow items-center">
            <Brand />
          </div>

          <button
            type="button"
            {...dialogCommand(MENU_ID, 'close')}
            className="-mr-2 px-2 text-label text-text transition-colors active:text-text-muted"
          >
            {t('app.closeMenu')}
          </button>
        </div>

        <MenuRows />

        <Link
          {...sectionLink('skills')}
          onClick={closeMenu}
          className="mt-auto button press button-primary"
        >
          {t('app.navAction')}
        </Link>
      </nav>
    </dialog>
  )
}

/**
 * A bar that stays at the top of the screen, lined up with the content column. The current section
 * is lit.
 */
export const SiteHeader = ({ menu }: MenuSlotProps) => {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card">
      <nav
        aria-label={t('app.primaryNavigation')}
        className="mx-auto flex h-16 max-w-page items-stretch gap-3 px-gutter"
      >
        <div className="flex items-center pr-3 max-lg:grow">
          <Brand />
        </div>

        <NavLinks menu={menu} />

        <div className="ml-auto flex items-center gap-7 max-lg:hidden">
          <a
            href={REPOSITORY_URL}
            className="flex h-full items-center gap-2 text-label font-medium text-text-muted transition-colors hover:text-text"
          >
            <BrandMark
              logo="/brands/github.svg"
              className="size-5"
            />

            {t('app.github')}
          </a>

          <Link
            {...sectionLink('skills')}
            className="button button-small press button-quiet"
          >
            {t('app.browse')}
          </Link>
        </div>

        <button
          type="button"
          {...dialogCommand(MENU_ID, 'show-modal')}
          aria-haspopup="dialog"
          className="button button-small press self-center button-quiet lg:hidden"
        >
          {t('app.menu')}
        </button>
      </nav>

      <PhoneMenu />
    </header>
  )
}
