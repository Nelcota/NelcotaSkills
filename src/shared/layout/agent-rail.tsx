import { Link } from '@tanstack/react-router'

import type { Device } from '#shared/backend'
import { t } from '#shared/i18n'
import { BrandLogo, connectedAssistants, Icon } from '#shared/ui'

import { RailTip } from './rail-tip'

const ITEM = 'group relative grid size-11 place-items-center rounded-row hover:bg-raised'

type AgentRailProps = {
  devices: readonly Device[]
}

/** The narrow column under the mark: the AI agents in use and the way to bring another. */
export const AgentRail = ({ devices }: AgentRailProps) => {
  return (
    <nav
      aria-label={t('app.agents')}
      className="side-rail max-lg:hidden print:hidden"
    >
      {connectedAssistants(devices).map(({ name, logo }) => (
        <Link
          key={logo}
          to="/assinatura"
          activeProps={{ 'aria-current': undefined }}
          className={ITEM}
        >
          <BrandLogo
            logo={logo}
            className="size-6"
          />

          <RailTip>{t('library.connected', { names: name })}</RailTip>
        </Link>
      ))}

      <Link
        to="/conectar"
        className={`${ITEM} text-muted hover:text-text`}
      >
        <Icon
          name="plus"
          className="size-6"
        />

        <RailTip>{t('app.connectAgent')}</RailTip>
      </Link>
    </nav>
  )
}
