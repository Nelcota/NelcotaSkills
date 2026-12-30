import { Link } from '@tanstack/react-router'

import type { Account } from '#shared/backend'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { RailTip } from './rail-tip'
import { UserMenu } from './user-menu'

const ITEM =
  'group relative grid size-11 place-items-center rounded-row text-muted hover:bg-raised hover:text-text aria-[current=page]:bg-accent-tint aria-[current=page]:text-accent'

type RailFootProps = {
  account: Account
}

/** The end of the narrow column: what is new and the person, at hand even with the menu closed. */
export const RailFoot = ({ account }: RailFootProps) => {
  return (
    <div className="side-foot max-lg:hidden print:hidden">
      <Link
        to="/minhas-skills"
        search={{ ver: 'novidades' }}
        activeProps={{ 'aria-current': undefined }}
        className={ITEM}
      >
        <Icon
          name="bell"
          className="size-6"
        />

        <RailTip>{t('library.whatsNew')}</RailTip>
      </Link>

      <UserMenu account={account} />
    </div>
  )
}
