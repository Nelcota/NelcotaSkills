import { Link } from '@tanstack/react-router'

import type { Device } from '#shared/backend'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { AsideSection } from './aside-section'
import { DeviceItem } from './device-item'

type DevicesSectionProps = {
  devices: readonly Device[]
}

/** The computers that use the skills, and the way to connect one more. */
export const DevicesSection = ({ devices }: DevicesSectionProps) => {
  const isEmpty = devices.length === 0

  return (
    <AsideSection title={t('billing.devices')}>
      <ul className="grid gap-6">
        {devices.map((device) => (
          <DeviceItem
            key={device.id}
            device={device}
          />
        ))}
      </ul>

      <Link
        to="/conectar"
        className={`button button-small self-start button-outline ${isEmpty ? '' : 'mt-3'}`}
      >
        <Icon
          name="plus"
          className="size-5"
        />

        {t(isEmpty ? 'billing.connectFirst' : 'billing.connectOther')}
      </Link>
    </AsideSection>
  )
}
