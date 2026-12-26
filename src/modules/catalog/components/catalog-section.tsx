import { t } from '#shared/i18n'
import { SectionHeading } from '#shared/ui'

import { listCategories } from '../catalog.service'
import type { SkillSummary } from '../catalog.types'
import { SkillBrowser } from './skill-browser'

type CatalogSectionProps = {
  skills: readonly SkillSummary[]
}

const titleOf = (skills: readonly SkillSummary[]) => {
  if (skills.length === 0) return t('catalog.countZero')

  const categories = listCategories(skills).length

  if (skills.length === 1) return t('catalog.countOne')

  if (categories < 2) return t('catalog.countOther', { count: skills.length })

  return t('catalog.sectionTitle', { count: skills.length, categories })
}

export const CatalogSection = ({ skills }: CatalogSectionProps) => {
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

      <div className="tray mt-16 lg:mt-section">
        <SkillBrowser skills={skills} />
      </div>
    </section>
  )
}
