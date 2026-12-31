import { useLinkProps } from '@tanstack/react-router'
import type { MouseEvent, ReactNode } from 'react'

type DoorLinkProps = {
  to: '/assinatura' | '/conectar' | '/configuracoes' | '/minhas-skills'
  /** One of the views of the library. */
  view?: 'favoritas' | 'novidades' | undefined
  onClick?: ((event: MouseEvent) => void) | undefined
  className: string
  children: ReactNode
}

/**
 * A shortcut to a page the menu already lists. The router says "current page" of every link to the
 * page that is open: here only the menu does, so that nobody hears it six times.
 */
export const DoorLink = ({ to, view, onClick, className, children }: DoorLinkProps) => {
  const { 'aria-current': _current, ...props } = useLinkProps({
    to,
    search: view === undefined ? {} : { ver: view },
    onClick,
    className,
  })

  return <a {...props}>{children}</a>
}
