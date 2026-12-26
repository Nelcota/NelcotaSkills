import { FaqSection, InviteSection } from '#modules/install'
import { type FeaturedShowcase, FeaturedShowcases } from '#modules/showcase'
import { t } from '#shared/i18n'

import type { HomeData } from '../catalog.types'
import { CatalogHero } from './catalog-hero'
import { CatalogSection } from './catalog-section'
import { FolderColumn } from './folder-column'
import { Highlights } from './highlights'
import { HowTo } from './how-to'
import { NewsColumn } from './news-column'
import { WorksWith } from './works-with'

type CatalogPageProps = {
  home: HomeData
  /** Before and after examples to try right on the home page. */
  examples: readonly FeaturedShowcase[]
}

export const CatalogPage = ({ home, examples }: CatalogPageProps) => {
  const { skills, scenes, highlights, news, story } = home

  return (
    <>
      <CatalogHero
        scenes={scenes}
        latest={news[0] ?? null}
      />

      <WorksWith />

      <FeaturedShowcases examples={examples} />

      <CatalogSection skills={skills} />

      <Highlights cards={highlights} />

      <HowTo
        skills={skills}
        story={story}
      />

      <div className="pt-section">
        <div className="tray mt-12 grid gap-x-6 lg:mt-section lg:grid-cols-2">
          <FolderColumn count={skills.length} />

          <NewsColumn items={news} />
        </div>
      </div>

      <FaqSection />

      {story !== null && (
        <InviteSection
          title={t('catalog.inviteTitle')}
          name={story.name}
        />
      )}
    </>
  )
}
