import { t } from '#shared/i18n'
import { PasteWindow, useTabs } from '#shared/ui'

import { CONNECT_COMMAND } from '../connect.service'

type CommandTabsProps = {
  onCopy: () => void
}

const TABS = ['connect.command', 'connect.ask'] as const

/** The same thing in two ways: a command for the terminal, or a sentence for the assistant. */
export const CommandTabs = ({ onCopy }: CommandTabsProps) => {
  const { selected, setSelected, onKeyDown, register } = useTabs(TABS.length)

  const isCommand = selected === 0
  const text = isCommand ? CONNECT_COMMAND : t('connect.askText', { command: CONNECT_COMMAND })

  return (
    <>
      <div
        role="tablist"
        aria-label={t('connect.ways')}
        className="flex flex-wrap gap-1 p-1.5"
      >
        {TABS.map((label, index) => (
          <button
            key={label}
            ref={register(index)}
            type="button"
            role="tab"
            id={`conectar-aba-${String(index)}`}
            aria-controls="conectar-texto"
            aria-selected={selected === index}
            tabIndex={selected === index ? 0 : -1}
            onClick={() => setSelected(index)}
            onKeyDown={onKeyDown}
            className="min-h-11 rounded-row px-3 text-note text-muted hover:text-text aria-selected:bg-lift-chosen aria-selected:font-semibold aria-selected:text-text"
          >
            {t(label)}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id="conectar-texto"
        aria-labelledby={`conectar-aba-${String(selected)}`}
      >
        <PasteWindow
          key={selected}
          place={isCommand ? 'terminal' : 'chat'}
          text={text}
          label={t(isCommand ? 'paste.copyCommand' : 'paste.copyMessage')}
          isMain
          isInner
          onCopy={onCopy}
        />
      </div>
    </>
  )
}
