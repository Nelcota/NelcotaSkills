import { FaqSection, InviteSection } from '#modules/install'
import { type FeaturedShowcase, FeaturedShowcases, type SkillPreview } from '#modules/showcase'
import { t } from '#shared/i18n'

import { pickFeatured } from '../catalog.service'
import type { HomeData } from '../catalog.types'
import { CatalogHero } from './catalog-hero'
import { CatalogSection } from './catalog-section'
import { MosaicSection } from './mosaic-section'
import { WorksWith } from './works-with'

type CatalogPageProps = {
  home: HomeData
  /** Before and after examples to try right at the top of the page. */
  examples: readonly FeaturedShowcase[]
  /** What each skill's result looks like, small. */
  previews: readonly SkillPreview[]
}

export const CatalogPage = ({ home, examples, previews }: CatalogPageProps) => {
  const { skills, highlights, news } = home
  const featured = pickFeatured(skills)?.name ?? null

  return (
    <>
      <CatalogHero>
        <FeaturedShowcases examples={examples} />
      </CatalogHero>

      <WorksWith />

      <CatalogSection
        skills={skills}
        previews={previews}
      />

      <MosaicSection
        highlights={highlights}
        previews={previews}
        news={news}
        featured={featured}
      />

      <FaqSection />

      {featured !== null && (
        <InviteSection
          title={t('catalog.inviteTitle')}
          name={featured}
        />
      )}
    </>
  )
}
