import { backend, type Device, useAction } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { ASSISTANTS, BrandLogo, BusyButton, Icon, RichText } from '#shared/ui'

type DeviceItemProps = {
  device: Device
}

const stateOf = ({ isConnected, isInUse }: Device) => {
  if (!isConnected) return t('billing.disconnected')

  return t(isInUse ? 'billing.inUse' : 'billing.connected')
}

const Assistants = ({ assistants }: Pick<Device, 'assistants'>) => {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-note text-muted">
      {assistants.map((assistant) => (
        <li
          key={assistant}
          className="flex items-center gap-1.75"
        >
          <BrandLogo
            logo={ASSISTANTS[assistant].logo}
            className="size-4"
          />

          {ASSISTANTS[assistant].name}
        </li>
      ))}
    </ul>
  )
}

/** Connects the computer again, or takes the skills away from it. One button, so the focus stays. */
const DeviceSwitch = ({ device }: DeviceItemProps) => {
  const { id, name, isConnected } = device

  const { isBusy, error, run } = useAction()

  const action = t(isConnected ? 'billing.disconnect' : 'billing.reconnect')
  const { disconnect, reconnect } = backend.devices

  return (
    <div className="mt-6 grid gap-3">
      <BusyButton
        type="button"
        isBusy={isBusy}
        busyLabel={t(isConnected ? 'billing.disconnecting' : 'billing.reconnecting')}
        onClick={() => void run(() => (isConnected ? disconnect(id) : reconnect(id)))}
        className={`button button-small justify-self-start ${isConnected ? 'button-danger' : 'button-outline'}`}
      >
        <Icon
          name="power"
          className="size-5"
        />

        {action}
        <span className="sr-only">{name}</span>
      </BusyButton>

      <FailureNotice
        error={error}
        title={t('billing.deviceFailed')}
      />
    </div>
  )
}

/** One computer: what it is, whether it is connected, and with which assistants. */
export const DeviceItem = ({ device }: DeviceItemProps) => {
  const { name, system, kind, isConnected, assistants } = device

  return (
    <li>
      <div className="flex items-start gap-4">
        <span className="grid size-13 shrink-0 place-items-center rounded-box bg-selected">
          <Icon
            name={kind === 'laptop' ? 'laptop' : 'computer'}
            className="size-6"
          />
        </span>

        <div className="min-w-0 flex-1">
          <b className="block text-lead wrap-anywhere">{name}</b>

          <span className="text-note text-muted">
            <RichText
              message="billing.deviceLine"
              parts={{
                system,
                state: (
                  <span className={isConnected ? 'text-good' : ''}>{stateOf(device)}</span>
                ),
              }}
            />
          </span>

          {isConnected && <Assistants assistants={assistants} />}
        </div>
      </div>

      <DeviceSwitch device={device} />
    </li>
  )
}
