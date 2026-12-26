import { installCommand } from '#contract'
import { CopyButton } from '#modules/install'
import { t } from '#shared/i18n'

type InstallBarProps = {
  name: string
  totals: string
  /** Shown only while no other install command is in view. */
  isVisible: boolean
}

/** A small bar at the foot of the screen, so the install command is one click away anywhere. */
export const InstallBar = ({ name, totals, isVisible }: InstallBarProps) => {
  const state = isVisible
    ? 'translate-y-0 opacity-100'
    : 'pointer-events-none translate-y-4 opacity-0'

  return (
    <aside
      aria-label={t('skill.barLabel')}
      inert={!isVisible}
      className={`fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 transition-[opacity,translate] duration-250 ease-out ${state}`}
    >
      <div className="flex max-w-full items-center gap-4 rounded-pill border border-border-strong bg-surface py-1.5 pr-1.5 pl-5 shadow-float">
        <div className="min-w-0">
          <p className="truncate font-mono text-label text-text">{name}</p>

          <p className="text-note text-text-muted max-sm:hidden">{totals}</p>
        </div>

        <CopyButton command={installCommand(name)} />
      </div>
    </aside>
  )
}
