import { t, type TranslationKey } from '#shared/i18n'
import { BrandMark } from '#shared/ui'

type Brand = {
  name: TranslationKey
  logo: string
}

const BRANDS: readonly Brand[] = [
  { name: 'catalog.brandClaude', logo: '/brands/claude.svg' },
  { name: 'catalog.brandCodex', logo: '/brands/codex.svg' },
  { name: 'catalog.brandGemini', logo: '/brands/gemini.svg' },
  { name: 'catalog.brandCursor', logo: '/brands/cursor.svg' },
  { name: 'catalog.brandCopilot', logo: '/brands/github-copilot.svg' },
]

/** The assistants that read SKILL.md folders, in one row and one color. */
export const WorksWith = () => {
  return (
    <section
      aria-label={t('catalog.worksWith')}
      className="border-t border-border"
    >
      <ul className="mx-auto flex max-w-page flex-wrap justify-between gap-x-7 gap-y-5 px-gutter py-8 max-sm:justify-start lg:gap-x-10 lg:py-12">
        {BRANDS.map(({ name, logo }) => (
          <li
            key={name}
            className="flex items-center gap-3 text-headline text-text-soft lg:text-subtitle lg:font-medium"
          >
            <BrandMark
              logo={logo}
              className="size-6 lg:size-7"
            />

            {t(name)}
          </li>
        ))}
      </ul>
    </section>
  )
}
