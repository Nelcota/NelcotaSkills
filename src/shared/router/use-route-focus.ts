import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'

/** Marks an element the focus was moved to, so global.css can leave it without a ring. */
const LANDING_ATTRIBUTE = 'data-landing'

/** On a control that changes the page around itself, so whoever is pressing it stays on it. */
const KEEP_FOCUS = '[data-keep-focus]'

/** The section the address names, else the page title, else the main content. */
const findLanding = (hash: string) => {
  const section = hash === '' ? null : document.getElementById(hash)

  if (section !== null) return section

  return document.querySelector<HTMLElement>('main h1') ?? document.querySelector('main')
}

const focusLanding = (hash: string) => {
  const landing = findLanding(hash)

  if (landing === null) return

  if (!landing.hasAttribute('tabindex')) landing.setAttribute('tabindex', '-1')

  landing.setAttribute(LANDING_ATTRIBUTE, '')
  // The router already scrolled the page where it belongs.
  landing.focus({ preventScroll: true })
}

/**
 * After a navigation inside the site, moves the focus to where the visitor landed: the section a
 * hash link points at, else the new page's title. Without it the focus stays on a link that is gone
 * or far above, and a screen reader says nothing about the new page. The first load is left alone.
 */
export const useRouteFocus = () => {
  const router = useRouter()

  useEffect(() => {
    return router.subscribe('onRendered', (event) => {
      if (event.fromLocation === undefined) return

      if (!event.pathChanged && !event.hashChanged) return

      const pressed = document.activeElement?.closest(KEEP_FOCUS) ?? null

      if (pressed !== null) return

      focusLanding(event.toLocation.hash)
    })
  }, [router])
}
