import { useToday } from '#modules/billing'
import type { Session } from '#shared/backend'
import { t } from '#shared/i18n'
import { AccountPage, AppBar, BackButton, PageLight } from '#shared/layout'
import { ActingObject, connectedAssistants } from '#shared/ui'

import { useSkillFocus } from '../hooks/use-skill-focus'
import {
  describeFoot,
  findSkill,
  readLibraryNews,
  readLock,
  searchSkills,
} from '../library.service'
import type { LibrarySkill, LibraryView, NewsKind } from '../library.types'
import { ConnectedLink } from './connected-link'
import { Favorites } from './favorites'
import { LibraryHero } from './library-hero'
import { LibraryNotice } from './library-notice'
import { LibrarySummary } from './library-summary'
import { NewsList } from './news-list'
import { SkillList } from './skill-list'
import { SkillPanel } from './skill-panel'
import { SkillParade } from './skill-parade'

type LibraryPageProps = {
  skills: readonly LibrarySkill[]
  /** The skill the address names. */
  open: string | undefined
  view?: LibraryView | undefined
  /** What the person typed to find a skill. */
  query?: string | undefined
  /** Which news are on the list. */
  kind?: NewsKind | undefined
}

type LibraryProps = LibraryPageProps & {
  session: Session
}

const objectOf = (view: LibraryView | undefined, skills: readonly LibrarySkill[]) => {
  if (view === undefined) return <SkillParade skills={skills} />

  return <ActingObject name={view === 'favoritas' ? 'star' : 'bell'} />
}

/** The first page of the library, with no other view and nothing searched. */
const isHome = (view: LibraryView | undefined, query: string | undefined) => {
  return view === undefined && query === undefined
}

const TITLES = {
  favoritas: 'library.favorites',
  novidades: 'library.whatsNew',
} as const

const Shelf = ({ session, skills, view, kind, query = '' }: Omit<LibraryProps, 'open'>) => {
  const today = useToday()

  if (view === 'novidades') {
    return (
      <NewsList
        skills={skills}
        kind={kind}
      />
    )
  }

  const favorites = new Set(session.favoriteSkills)
  const kept = view === 'favoritas' ? skills.filter(({ name }) => favorites.has(name)) : skills
  const found = searchSkills(kept, query)

  if (found.length === 0 && view !== 'favoritas') {
    return (
      <output className="block px-gutter pb-12 text-muted lg:px-7">
        {t('library.noResults', { query })}
      </output>
    )
  }

  if (view === 'favoritas') {
    return (
      <Favorites
        skills={found}
        lock={readLock(session, today)}
      />
    )
  }

  return (
    <SkillList
      skills={found}
      isLocked={readLock(session, today) !== null}
      opened={session.openedSkills ?? []}
    />
  )
}

type OpenSkillProps = {
  session: Session
  skill: LibrarySkill
}

const OpenSkill = ({ session, skill }: OpenSkillProps) => {
  const today = useToday()

  const lock = readLock(session, today)
  const assistants = connectedAssistants(session.devices)

  return (
    <>
      <h1 className="sr-only">{t('library.title')}</h1>

      <PageLight />

      <BackButton
        to="/minhas-skills"
        className="mx-gutter mt-3 mb-4 lg:mx-7 lg:mt-7"
      />

      <SkillPanel
        skill={skill}
        lock={skill.isFree ? null : lock}
        foot={describeFoot({ isFree: skill.isFree, lock, assistants })}
        isFavorite={session.favoriteSkills?.includes(skill.name) ?? false}
      />
    </>
  )
}

/** The first page of the library: the person's things at a glance, then every skill. */
const Home = ({ session, skills }: Pick<LibraryProps, 'session' | 'skills'>) => {
  const today = useToday()

  const news = readLibraryNews(session, today)

  return (
    <>
      {news === null ? (
        <LibrarySummary
          session={session}
          skills={skills}
        />
      ) : (
        <LibraryHero
          news={news}
          session={session}
          today={today}
        />
      )}

      <SkillList
        skills={skills}
        isLocked={readLock(session, today) !== null}
        opened={session.openedSkills ?? []}
      />
    </>
  )
}

/** The library as the address asks for it, or the skill it names. */
const Library = ({ session, skills, open, view, query, kind }: LibraryProps) => {
  const today = useToday()

  const skill = findSkill(skills, open)

  useSkillFocus(skill?.name)

  if (skill !== undefined) {
    return (
      <OpenSkill
        session={session}
        skill={skill}
      />
    )
  }

  return (
    <>
      <AppBar
        title={t(view === undefined ? 'library.title' : TITLES[view])}
        back={isHome(view, query) ? undefined : <BackButton to="/minhas-skills" />}
        object={objectOf(view, skills)}
      >
        <ConnectedLink devices={session.devices} />
      </AppBar>

      <div className="px-gutter pb-7 empty:hidden lg:px-7">
        <LibraryNotice
          session={session}
          today={today}
          isSaid={isHome(view, query)}
        />
      </div>

      {isHome(view, query) ? (
        <Home
          session={session}
          skills={skills}
        />
      ) : (
        <Shelf
          session={session}
          skills={skills}
          view={view}
          query={query}
          kind={kind}
        />
      )}
    </>
  )
}

/** The person's skills: the list and the one that is open. */
export const LibraryPage = (props: LibraryPageProps) => {
  return (
    <AccountPage isFull>
      {(session) => (
        <Library
          {...props}
          session={session}
        />
      )}
    </AccountPage>
  )
}
