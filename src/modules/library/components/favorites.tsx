import { useId, useState } from 'react'

import { backend } from '#shared/backend'
import { t } from '#shared/i18n'
import { ActingIcon, Icon } from '#shared/ui'

import type { LibrarySkill, LockReason } from '../library.types'
import { FavoriteActions, RemovedNote } from './favorite-actions'
import { LockedAsks } from './locked-asks'
import { SkillAsks } from './skill-asks'

type FavoritesProps = {
  skills: readonly LibrarySkill[]
  /** Why the paid skills are closed, or null. */
  lock: LockReason | null
}

type FavoriteProps = {
  skill: LibrarySkill
  lock: LockReason | null
  onRemove: () => void
}

/** The requests of a skill, and what else can be done with it. */
const OpenedFavorite = ({ skill, lock, onRemove }: FavoriteProps) => {
  return (
    <>
      {lock === null ? (
        <SkillAsks
          asks={skill.asks}
          title={t('library.asksOf', { title: skill.title })}
          isRow
        />
      ) : (
        <div className="px-6">
          <LockedAsks lock={lock} />
        </div>
      )}

      <FavoriteActions
        name={skill.name}
        onRemove={onRemove}
      />
    </>
  )
}

/**
 * A block that never moves or changes size. Its requests open under its row, as wide as the row:
 * the dense grid keeps the next blocks beside this one.
 */
const FavoriteBlock = ({ skill, lock, onRemove }: FavoriteProps) => {
  const id = useId()
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => setIsOpen(!isOpen)}
        className={`group tile flex flex-col gap-10 p-6 text-left ${isOpen ? 'text-info tile-open' : 'text-muted'}`}
      >
        <span className="flex w-full items-center justify-between">
          <ActingIcon
            icon={skill.icon}
            className="size-9 text-accent"
          />

          <Icon
            name="down"
            className="size-5 transition-transform group-aria-expanded:rotate-180"
          />
        </span>

        <span>
          <span className="block text-task text-text">{skill.title}</span>
          <span className="mt-1 block text-pretty">{skill.use}</span>
        </span>
      </button>

      <div
        id={id}
        hidden={!isOpen}
        className="tile col-span-full animate-enter py-5 tile-open"
      >
        <OpenedFavorite
          skill={skill}
          lock={lock}
          onRemove={onRemove}
        />
      </div>
    </>
  )
}

/** The skills the person keeps at hand. */
export const Favorites = ({ skills, lock }: FavoritesProps) => {
  const [removed, setRemoved] = useState<LibrarySkill | null>(null)

  const remove = async (skill: LibrarySkill) => {
    setRemoved(skill)
    await backend.library.setFavorite(skill.name, false)
  }

  const undo = async () => {
    if (removed !== null) await backend.library.setFavorite(removed.name, true)

    setRemoved(null)
  }

  return (
    <div className="grid grid-flow-dense gap-3 px-gutter pb-12 md:grid-cols-2 lg:px-7 xl:grid-cols-3">
      {removed !== null && (
        <RemovedNote
          title={removed.title}
          onUndo={() => void undo()}
        />
      )}

      {skills.map((skill) => (
        <FavoriteBlock
          key={skill.name}
          skill={skill}
          lock={skill.isFree ? null : lock}
          onRemove={() => void remove(skill)}
        />
      ))}

      {skills.length === 0 && (
        <p className="col-span-full text-muted">{t('library.noFavorites')}</p>
      )}
    </div>
  )
}
