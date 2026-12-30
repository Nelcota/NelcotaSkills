import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

const STEPS = [
  { icon: 'copy', text: 'connect.stepCopy' },
  { icon: 'computer', text: 'connect.stepPaste' },
  { icon: 'check', text: 'connect.stepAllow' },
] as const

/** What happens after the copy, in order. */
export const ConnectSteps = () => {
  return (
    <ol className="grid gap-3 md:grid-cols-3">
      {STEPS.map(({ icon, text }) => (
        <li
          key={text}
          className="tile flex items-center gap-4 p-6 md:min-h-36 md:flex-col md:items-start md:justify-between"
        >
          <Icon
            name={icon}
            className="size-7 shrink-0"
          />

          <span className="text-lead">{t(text)}</span>
        </li>
      ))}
    </ol>
  )
}
