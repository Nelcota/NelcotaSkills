import { type KeyboardEvent, useRef } from 'react'

import type { SkillView } from '#modules/skill'
import { t } from '#shared/i18n'
import { isScene, SceneDrawing } from '#shared/illustration'
import { useArrival } from '#shared/motion'

import { distanceIn } from '../home.service'
import { readArrow, type useRibbon } from '../hooks/use-ribbon'

const COPIES = [0, 1, 2] as const

type SkillRibbonProps = {
  skills: readonly SkillView[]
  ribbon: ReturnType<typeof useRibbon>
}

type CardProps = {
  skill: SkillView
  /** Its place among the three copies. */
  index: number
  isCopy: boolean
  ribbon: ReturnType<typeof useRibbon>
}

/** One skill as its own small scene. The copies only close the circle, so nobody reaches them. */
const Card = ({ skill, index, isCopy, ribbon }: CardProps) => {
  const { name, title, isFree } = skill

  return (
    <button
      type="button"
      tabIndex={isCopy ? -1 : 0}
      aria-pressed={index === ribbon.center}
      onPointerEnter={() => ribbon.show(index)}
      onClick={() => {
        ribbon.rest()
        ribbon.go(index)
      }}
      className="ribbon-card"
    >
      <span className="ribbon-scene">
        {isScene(name) && (
          <SceneDrawing
            name={name}
            isBroken={ribbon.broken === index}
          />
        )}
      </span>

      <span className="flex justify-center gap-2 pt-3 whitespace-nowrap text-muted">
        <span className="ribbon-name">{title}</span>
        {isFree && <span>{t('ui.free')}</span>}
      </span>
    </button>
  )
}

const Cards = ({ skills, ribbon }: SkillRibbonProps) => {
  return COPIES.flatMap((copy) =>
    skills.map((skill, place) => {
      const index = copy * skills.length + place

      return (
        <li
          key={`${String(copy)}-${skill.name}`}
          aria-hidden={copy !== 1}
          data-distance={distanceIn(index, ribbon.center, skills.length)}
        >
          <Card
            skill={skill}
            index={index}
            isCopy={copy !== 1}
            ribbon={ribbon}
          />
        </li>
      )
    }),
  )
}

/** Every skill in a row that goes around, the chosen one in the middle and larger. */
export const SkillRibbon = ({ skills, ribbon }: SkillRibbonProps) => {
  const shell = useRef<HTMLDivElement>(null)

  useArrival(shell, {
    from: 0.02,
    length: 0.5,
    onProgress: (progress) => {
      if (shell.current !== null) {
        shell.current.style.translate = `0 ${(1 - progress) ** 3 * 5}rem`
      }
    },
  })

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const way = readArrow(event)

    if (way === 0) return

    event.preventDefault()
    ribbon.step(way)
  }

  return (
    <div ref={shell}>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the arrows and the drag scroll the row; its buttons do the choosing */}
      <ul
        ref={ribbon.list}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- it scrolls, so the keyboard has to reach it
        tabIndex={0}
        aria-label={t('home.choose')}
        onKeyDown={onKeyDown}
        onScrollEnd={ribbon.onScrollEnd}
        {...ribbon.hover}
        onTouchStart={ribbon.rest}
        onWheel={ribbon.rest}
        onFocus={ribbon.rest}
        className="ribbon"
      >
        <Cards
          skills={skills}
          ribbon={ribbon}
        />
      </ul>
    </div>
  )
}
