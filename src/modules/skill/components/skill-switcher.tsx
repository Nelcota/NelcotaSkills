import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { preloadExample } from '../hooks/preload-example'
import { findNeighbors } from '../skill.service'
import type { SkillView } from '../skill.types'

type SkillSwitcherProps = {
  skills: readonly SkillView[]
  skill: SkillView
  /** The sizes attribute of the pictures, to fetch the neighbors in the right width. */
  sizes: string
  onChange: (name: string) => void
}

type ArrowProps = {
  icon: 'chevron' | 'left'
  label: string
  target: SkillView
  sizes: string
  onChange: (name: string) => void
}

const Arrow = ({ icon, label, target, sizes, onChange }: ArrowProps) => {
  const prepare = () => preloadExample(target, sizes)

  return (
    <button
      type="button"
      aria-label={label}
      onPointerEnter={prepare}
      onFocus={prepare}
      onClick={() => onChange(target.name)}
      className="grid size-11 shrink-0 place-items-center rounded-pill bg-lift transition-colors duration-150 hover:bg-lift-chosen active:scale-96"
    >
      <Icon
        name={icon}
        className="size-5"
      />
    </button>
  )
}

/** The arrows that go through the skills, around the place of the one shown. */
export const SkillSwitcher = ({ skills, skill, sizes, onChange }: SkillSwitcherProps) => {
  const neighbors = findNeighbors(skills, skill.name)

  if (neighbors === null) return null

  const { index, previous, next } = neighbors

  return (
    <fieldset
      aria-label={t('skill.switch')}
      data-keep-focus
      className="flex items-center justify-between gap-1 max-md:w-full"
    >
      <Arrow
        icon="left"
        label={t('skill.previous', { title: previous.title })}
        target={previous}
        sizes={sizes}
        onChange={onChange}
      />

      <output className="min-w-29 text-center font-medium tabular-nums">
        {t('skill.position', { current: index + 1, total: skills.length })}
      </output>

      <Arrow
        icon="chevron"
        label={t('skill.next', { title: next.title })}
        target={next}
        sizes={sizes}
        onChange={onChange}
      />
    </fieldset>
  )
}
