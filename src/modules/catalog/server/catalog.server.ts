import { HIGHLIGHT_ARTS } from '#contract'
import { loadCatalog, type Skill } from '#core'

import { toMenu, toSummary } from '../catalog.service'
import type { HighlightCard, HomeData, NewsItem, SkillsMenuData } from '../catalog.types'

/** The mosaic has room for one large tile and four small ones. */
const MAX_HIGHLIGHTS = 5

const MAX_NEWS = 4

const readHighlights = (skills: readonly Skill[]): HighlightCard[] => {
  const cards = skills.flatMap(({ name, page }) => {
    const card = page?.highlight ?? null

    if (card === null) return []

    return [{ ...card, name }]
  })

  return cards
    .toSorted((a, b) => HIGHLIGHT_ARTS.indexOf(a.art) - HIGHLIGHT_ARTS.indexOf(b.art))
    .slice(0, MAX_HIGHLIGHTS)
}

const readNews = (skills: readonly Skill[]): NewsItem[] => {
  const news = skills.flatMap(({ name, page }) => {
    const item = page?.news ?? null

    if (item === null) return []

    return [{ ...item, name }]
  })

  return news.toSorted((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_NEWS)
}

/** Runs at build time, on the catalog read once. */
export const readHome = async (): Promise<HomeData> => {
  const { skills } = await loadCatalog(process.env)

  return {
    skills: skills.map(toSummary),
    highlights: readHighlights(skills),
    news: readNews(skills),
  }
}

/** Only what the navbar menu and the footer show, for every page. */
export const readSkillsMenu = async (): Promise<SkillsMenuData> => {
  const { skills } = await loadCatalog(process.env)

  return toMenu(skills.map(toSummary))
}
