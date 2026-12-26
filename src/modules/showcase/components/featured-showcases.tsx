import { useState } from 'react'

import { t } from '#shared/i18n'
import { SectionHeading, useTabs } from '#shared/ui'

import { featuredTabId } from '../showcase.service'
import type { FeaturedShowcase, ViewerSide } from '../showcase.types'
import { FeaturedStage } from './featured-stage'
import { FeaturedTabs } from './featured-tabs'

type FeaturedShowcasesProps = {
  examples: readonly FeaturedShowcase[]
}

const PANEL_ID = 'featured-panel'

/** The proof on the home page: one tab per skill, its request and both results in the same frame. */
export const FeaturedShowcases = ({ examples }: FeaturedShowcasesProps) => {
  const tabs = useTabs(examples.length)
  const [side, setSide] = useState<ViewerSide>('before')

  const current = examples[tabs.selected]

  if (current === undefined) return null

  return (
    <section
      id="antes-e-depois"
      aria-labelledby="featured-title"
      className="pt-section"
    >
      <SectionHeading
        id="featured-title"
        title={t('showcase.title')}
        hint={t('showcase.homeHint')}
      />

      <div className="tray mt-16 lg:mt-section">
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
            side={side}
            onSide={setSide}
          />
        </div>
      </div>
    </section>
  )
}
