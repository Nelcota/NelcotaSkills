import { t } from '#shared/i18n'
import { BrandLogo, Icon } from '#shared/ui'

import { useCopy } from '../hooks/use-copy'
import { AGENTS } from '../install.service'

type CopyButtonProps = {
  command: string
  /** Ends the button with the marks of the assistants the command works for. */
  hasBrands?: boolean
}

type LabelProps = {
  isCopied: boolean
}

/** Both labels share one cell, so the button keeps its width when the text changes. */
const Label = ({ isCopied }: LabelProps) => {
  return (
    <span className="grid">
      <span
        aria-hidden={isCopied}
        className={`col-start-1 row-start-1 ${isCopied ? 'invisible' : ''}`}
      >
        {t('install.copy')}
      </span>

      <span
        aria-hidden={!isCopied}
        className={`col-start-1 row-start-1 flex items-center justify-center gap-2 ${isCopied ? 'animate-pop' : 'invisible'}`}
      >
        <Icon
          name="done"
          className="size-5"
        />

        {t('install.copied')}
      </span>
    </span>
  )
}

/** The install command behind one main button, for places that do not show the whole line. */
export const CopyButton = ({ command, hasBrands = false }: CopyButtonProps) => {
  const { isCopied, copy } = useCopy()

  return (
    <button
      type="button"
      onClick={() => void copy(command)}
      className="button press button-primary"
    >
      <Label isCopied={isCopied} />

      {hasBrands &&
        AGENTS.map((agent) => (
          <BrandLogo
            key={agent.id}
            logo={agent.logo}
            className="size-5"
          />
        ))}
    </button>
  )
}
