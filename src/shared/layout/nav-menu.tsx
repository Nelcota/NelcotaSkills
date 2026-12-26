import { type ReactNode, useId } from 'react'

import { useHoverMenu } from './use-hover-menu'

type NavMenuProps = {
  label: string
  /** The section the menu leads to is in the middle of the screen. */
  isActive: boolean
  children: ReactNode
}

/**
 * A navbar item that drops a native popover hanging from the bar (`nav-panel` in
 * global.css). It opens on hover and by click or keyboard.
 */
export const NavMenu = ({ label, isActive, children }: NavMenuProps) => {
  const menu = useHoverMenu()
  const panelId = useId()

  return (
    <li
      ref={menu.rootRef}
      className="flex h-full"
      {...menu.rootProps}
    >
      <button
        type="button"
        popoverTarget={panelId}
        aria-expanded={menu.isOpen}
        aria-controls={panelId}
        data-active={isActive || undefined}
        onClick={menu.onTriggerClick}
        className="flex h-full items-center gap-2.5 px-4 font-medium text-text-muted transition-colors before:size-1.5 before:rounded-pill before:bg-field-edge before:transition-colors hover:text-text aria-expanded:text-text aria-expanded:before:bg-mint data-active:text-text data-active:before:bg-mint"
      >
        {label}
      </button>

      <div
        ref={menu.panelRef}
        id={panelId}
        popover="auto"
        className="nav-panel popover-drop rounded-b-card border border-t-0 border-border bg-tray p-0 text-text shadow-window"
        {...menu.panelProps}
      >
        {children}
      </div>
    </li>
  )
}
