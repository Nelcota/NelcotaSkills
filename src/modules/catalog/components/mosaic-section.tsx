import type { SkillPreview } from '#modules/showcase'
import { t } from '#shared/i18n'
import { SectionHeading } from '#shared/ui'

import type { HighlightCard, NewsItem } from '../catalog.types'
import { InstructionsTile, ScriptsTile } from './folder-tiles'
import { HighlightTile } from './highlight-tile'
import { InstallTile } from './install-tile'
import { NewsTile } from './news-tile'

type MosaicSectionProps = {
  highlights: readonly HighlightCard[]
  previews: readonly SkillPreview[]
  news: readonly NewsItem[]
  /** The skill whose command the install tile shows, or null with an empty catalog. */
  featured: string | null
}

const TITLE_ID = 'highlights-title'

const pictureOf = (previews: readonly SkillPreview[], name: string) => {
  return previews.find((preview) => preview.name === name)?.before ?? null
}

/**
 * Everything else about the skills in one tray of tiles: what went unnoticed until one of them
 * looked, how to install, what changed lately and what comes in the folder.
 */
export const MosaicSection = (props: MosaicSectionProps) => {
  const { highlights, previews, news, featured } = props

  const hasHighlights = highlights.length > 0

  return (
    <div className="pt-section">
      {hasHighlights && (
        <SectionHeading
          id={TITLE_ID}
          title={t('catalog.highlightsTitle')}
          hint={t('catalog.highlightsHint')}
        />
      )}

      <div className="tray mt-10 grid grid-cols-1 gap-2.5 md:auto-rows-84 md:grid-cols-2 lg:mt-16 lg:gap-4.5 xl:grid-cols-4">
        {hasHighlights && (
          <ul
            aria-labelledby={TITLE_ID}
            className="contents"
          >
            {highlights.map((card) => (
              <HighlightTile
                key={card.name}
                card={card}
                picture={pictureOf(previews, card.name)}
              />
            ))}
          </ul>
        )}

        <InstallTile name={featured} />

        <NewsTile items={news} />

        <InstructionsTile />

        <ScriptsTile />
      </div>
    </div>
  )
}
