import { shortName } from '#shared/format'
import { t } from '#shared/i18n'
import { Icon, type useTabs } from '#shared/ui'

import { featuredTabId } from '../showcase.service'
import type { FeaturedShowcase } from '../showcase.types'

type FeaturedTabsProps = {
  examples: readonly FeaturedShowcase[]
  tabs: ReturnType<typeof useTabs>
  panelId: string
}

/** One tab per skill. The chosen one flows into the stage under it. */
export const FeaturedTabs = ({ examples, tabs, panelId }: FeaturedTabsProps) => {
  return (
    <div
      role="tablist"
      aria-label={t('showcase.examples')}
      className="tab-row"
    >
      {examples.map(({ name, icon }, index) => (
        <button
          key={name}
          ref={tabs.register(index)}
          id={featuredTabId(name)}
          type="button"
          role="tab"
          aria-selected={index === tabs.selected}
          aria-controls={panelId}
          tabIndex={index === tabs.selected ? 0 : -1}
          onClick={() => tabs.setSelected(index)}
          onKeyDown={tabs.onKeyDown}
          className="tab-notch"
        >
          <Icon
            name={icon ?? 'folder'}
            className="size-5.5 max-xl:size-4.5"
          />

          {shortName(name)}
        </button>
      ))}
    </div>
  )
}
