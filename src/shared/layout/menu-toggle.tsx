import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { MENU_ID } from './account-sidebar'
import { RailTip } from './rail-tip'

type MenuToggleProps = {
  isOpen: boolean
  onToggle: () => void
}

/** Beside the name while the menu is open, and under the mark once it is closed. */
export const MenuToggle = ({ isOpen, onToggle }: MenuToggleProps) => {
  return (
    <button
      type="button"
      aria-expanded={isOpen}
      aria-controls={MENU_ID}
      onClick={onToggle}
      className="group side-toggle rounded-row text-muted hover:bg-raised hover:text-text max-lg:hidden print:hidden"
    >
      <Icon
        name={isOpen ? 'menuClose' : 'menuOpen'}
        className="size-5"
      />

      <RailTip>{t(isOpen ? 'app.closeMenu' : 'app.openMenu')}</RailTip>
    </button>
  )
}
