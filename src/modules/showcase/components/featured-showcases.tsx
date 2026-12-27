import { t } from '#shared/i18n'
import { useTabs } from '#shared/ui'

import { featuredTabId } from '../showcase.service'
import type { FeaturedShowcase } from '../showcase.types'
import { FeaturedStage } from './featured-stage'
import { FeaturedTabs } from './featured-tabs'

type FeaturedShowcasesProps = {
  examples: readonly FeaturedShowcase[]
}

const PANEL_ID = 'featured-panel'

/** The proof at the top of the home page: one tab per skill, with both results of one request. */
export const FeaturedShowcases = ({ examples }: FeaturedShowcasesProps) => {
  const tabs = useTabs(examples.length)

  const current = examples[tabs.selected]

  if (current === undefined) return null

  return (
    <section
      id="antes-e-depois"
      aria-labelledby="featured-title"
      className="tray"
    >
      <h2
        id="featured-title"
        className="sr-only"
      >
        {t('showcase.title')}
      </h2>

      <FeaturedTabs
        examples={examples}
        tabs={tabs}
        panelId={PANEL_ID}
      />

      <div
        id={PANEL_ID}
        role="tabpanel"
        aria-labelledby={featuredTabId(current.name)}
        className="stage"
      >
        <FeaturedStage
          key={current.name}
          example={current}
        />
      </div>
    </section>
  )
}
