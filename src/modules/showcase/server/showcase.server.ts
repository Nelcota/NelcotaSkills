import {
  loadCatalog,
  publishedFiles,
  renderMarkdown,
  type ShowcaseSide,
  type Skill,
} from '#core'

import { isTall, toPreview, toShowcaseView } from '../showcase.service'
import type { FeaturedShowcase, ShowcaseView, SkillPreview } from '../showcase.types'

/** One tab each on the home page, all in a single row. */
const MAX_FEATURED = 6

const toViews = ({ name, showcases }: Skill): ShowcaseView[] => {
  // The same names the skills Vite plugin publishes the files under.
  const withFiles = (slug: string, side: ShowcaseSide) => {
    if (side.kind === 'markdown') return side

    return { ...side, files: publishedFiles(name, slug, side) }
  }

  return showcases.map((showcase) =>
    toShowcaseView(
      {
        ...showcase,
        before: withFiles(showcase.slug, showcase.before),
        after: withFiles(showcase.slug, showcase.after),
      },
      { renderMarkdown },
    ),
  )
}

/** Runs at build time, on the catalog read once. A skill without showcase/ yields an empty list. */
export const readShowcaseViews = async (name: string): Promise<ShowcaseView[]> => {
  const skill = (await loadCatalog(process.env)).find(name)

  if (skill === null) return []

  return toViews(skill)
}

/** The order of the tabs: the featured skill first, then the wide pictures, which fill the stage. */
const stageOrder = (isFeatured: boolean, { before }: ShowcaseView) => {
  if (isFeatured) return 0

  return before.kind === 'image' && isTall(before.size) ? 2 : 1
}

/** The first pictured example of each skill. */
export const readFeaturedShowcases = async (): Promise<FeaturedShowcase[]> => {
  const { skills } = await loadCatalog(process.env)

  const pictured = skills.flatMap((skill) => {
    const showcase = toViews(skill).find((view) => view.before.kind === 'image')

    if (showcase === undefined) return []

    return [
      {
        name: skill.name,
        icon: skill.page?.icon ?? null,
        showcase,
        order: stageOrder(skill.page?.isFeatured ?? false, showcase),
      },
    ]
  })

  return pictured
    .toSorted((a, b) => a.order - b.order)
    .slice(0, MAX_FEATURED)
    .map(({ name, icon, showcase }) => ({ name, icon, showcase }))
}

/** A small look at each skill's first example, for the catalog and the highlight cards. */
export const readPreviews = async (): Promise<SkillPreview[]> => {
  const { skills } = await loadCatalog(process.env)

  return skills.flatMap((skill) =>
    toViews(skill)
      .slice(0, 1)
      .map((showcase) => toPreview(skill.name, showcase)),
  )
}
