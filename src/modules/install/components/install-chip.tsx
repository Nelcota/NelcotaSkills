import { installCommand } from '#contract'
import { t } from '#shared/i18n'

import { InstallCommand } from './install-command'

type InstallChipProps = {
  name: string
}

/** The command of one skill under a tag that names it, for the footer. */
export const InstallChip = ({ name }: InstallChipProps) => {
  return (
    <div className="flex max-w-md flex-col items-start">
      <p className="ml-4 rounded-t-row bg-mint-tint px-4 py-1.5 text-note text-mint">
        {t('app.installNamed', { name })}
      </p>

      <InstallCommand command={installCommand(name)} />
    </div>
  )
}
