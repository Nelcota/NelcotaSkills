import { t } from '#shared/i18n'
import { SCENES, SceneDrawing, useScene } from '#shared/illustration'
import { CheckMark } from '#shared/ui'

import type { FreeSkill } from '../free.types'

/** The second scene waits for the first one, so that only one asks to be watched. */
const TURN_MS = 1600

type OptionProps = {
  skill: FreeSkill
  /** Its place in the row, from 0. */
  turn: number
  isChosen: boolean
  onChoose: () => void
}

/** One skill as its own scene. The whole block chooses it. */
const Option = ({ skill, turn, isChosen, onChoose }: OptionProps) => {
  const { place, isBroken, hover } = useScene<HTMLLabelElement>(turn * TURN_MS)

  const { name, title, result } = skill

  return (
    <label
      ref={place}
      htmlFor={name}
      onPointerEnter={hover}
      className={`tile flex min-h-66 cursor-pointer flex-col p-6 outline-info has-focus-visible:outline-3 lg:min-h-80 lg:p-9 ${isChosen ? 'tile-warm' : ''}`}
    >
      <input
        id={name}
        type="radio"
        name="skill"
        value={name}
        checked={isChosen}
        onChange={onChoose}
        aria-describedby={`${name}-line`}
        className="sr-only"
      />

      <SceneDrawing
        name={name}
        isBroken={isBroken}
      />

      <span className="flex items-end justify-between gap-4 pt-4">
        <span className="min-w-0">
          <b className="block text-subheading">{title}</b>

          <span
            id={`${name}-line`}
            className="mt-1 grid text-info *:col-start-1 *:row-start-1 *:transition-opacity *:duration-300"
          >
            <span className={isBroken ? '' : 'opacity-0'}>{t(SCENES[name].mistake)}</span>
            <span className={isBroken ? 'opacity-0' : ''}>{result}</span>
          </span>
        </span>

        <CheckMark isChecked={isChosen} />
      </span>
    </label>
  )
}

type SkillChoiceProps = {
  skills: readonly FreeSkill[]
  chosen: string
  onChoose: (name: string) => void
}

/** Which of the free skills to install: two scenes, and a press on one takes it. */
export const SkillChoice = ({ skills, chosen, onChoose }: SkillChoiceProps) => {
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{t('free.choose')}</legend>

      <div className="grid gap-3 md:grid-cols-2">
        {skills.map((skill, index) => (
          <Option
            key={skill.name}
            skill={skill}
            turn={index}
            isChosen={skill.name === chosen}
            onChoose={() => onChoose(skill.name)}
          />
        ))}
      </div>
    </fieldset>
  )
}
