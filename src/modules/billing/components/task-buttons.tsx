import { BusyButton } from '#shared/ui'

type TaskButtonsProps = {
  /** Absent on a page that has its way back at the top. */
  back?: { label: string; onBack: () => void }
  isBusy: boolean
  busyLabel: string
  /** It ends something, so it is said in red. */
  isDanger?: boolean
  /** What the main button does. */
  children: string
}

/** The way back and the button that does it, side by side. */
export const TaskButtons = ({
  back,
  isBusy,
  busyLabel,
  isDanger = false,
  children,
}: TaskButtonsProps) => {
  return (
    <div
      className={`flex gap-3 md:*:flex-1 ${isDanger ? 'max-md:flex-col' : 'max-md:flex-col-reverse'}`}
    >
      {back !== undefined && (
        <button
          type="button"
          onClick={back.onBack}
          className={`button ${isDanger ? 'button-light' : 'button-outline'}`}
        >
          {back.label}
        </button>
      )}

      <BusyButton
        isBusy={isBusy}
        busyLabel={busyLabel}
        className={`button ${isDanger ? 'button-danger' : 'button-light'}`}
      >
        {children}
      </BusyButton>
    </div>
  )
}
