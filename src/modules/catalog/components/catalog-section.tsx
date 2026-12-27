import type { SkillPreview } from '#modules/showcase'
import { t } from '#shared/i18n'
import { SectionHeading } from '#shared/ui'

import { listCategories } from '../catalog.service'
import type { SkillSummary } from '../catalog.types'
import { SkillBrowser } from './skill-browser'

type CatalogSectionProps = {
  skills: readonly SkillSummary[]
  previews: readonly SkillPreview[]
}

const titleOf = (skills: readonly SkillSummary[]) => {
  if (skills.length === 0) return t('catalog.countZero')

  const categories = listCategories(skills).length

  if (skills.length === 1) return t('catalog.countOne')

  if (categories < 2) return t('catalog.countOther', { count: skills.length })

  return t('catalog.sectionTitle', { count: skills.length, categories })
}

export const CatalogSection = ({ skills, previews }: CatalogSectionProps) => {
  return (
    <section
      id="skills"
      aria-labelledby="skills-title"
      className="pt-section"
    >
      <SectionHeading
        id="skills-title"
        title={titleOf(skills)}
        hint={t('catalog.sectionHint')}
      />

      <div className="tray mt-10 lg:mt-16">
        <SkillBrowser
          skills={skills}
          previews={previews}
        />
      </div>
    </section>
  )
}
