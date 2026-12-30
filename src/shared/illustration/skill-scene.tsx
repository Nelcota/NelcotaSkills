import type { RefObject } from 'react'

import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { SceneDrawing } from './scene-drawing'
import { SCENES, isScene } from './scenes'

type CaptionProps = {
  label: string
  text: string
  isShown: boolean
  labelColor: string
}

/** One of the two captions. Both keep their room, so the block never changes height. */
const Caption = ({ label, text, isShown, labelColor }: CaptionProps) => {
  return (
    <span
      className={`col-start-1 row-start-1 transition-opacity duration-300 ${isShown ? '' : 'opacity-0'}`}
    >
      <span className={`block text-note ${labelColor}`}>{label}</span>
      <span className="block text-pretty">{text}</span>
    </span>
  )
}

type SkillSceneProps = {
  /** The technical name of the skill. */
  name: string
  labels: { before: string; after: string }
  /** The measured result, said once the mistake is put right. */
  result: string
  isBroken: boolean
  place: RefObject<HTMLButtonElement | null>
  onPlay: () => void
  onHover: () => void
  className?: string
}

/** The mistake a skill cares for, put right before the eyes, and what was measured after it. */
export const SkillScene = (props: SkillSceneProps) => {
  const { name, labels, result, isBroken, place, onPlay, onHover, className = '' } = props

  if (!isScene(name)) return null

  const { mistake } = SCENES[name]

  return (
    <button
      ref={place}
      type="button"
      onPointerEnter={onHover}
      onClick={onPlay}
      className={`group tile flex min-h-66 flex-col p-6 text-left ${className}`}
    >
      <Icon
        name="replay"
        className="absolute top-5 right-5 size-5 text-muted transition-colors group-hover:text-text"
      />

      <SceneDrawing
        name={name}
        isBroken={isBroken}
      />

      <span
        aria-hidden="true"
        className="grid pt-4"
      >
        <Caption
          label={labels.before}
          text={t(mistake)}
          isShown={isBroken}
          labelColor="text-accent"
        />

        <Caption
          label={labels.after}
          text={result}
          isShown={!isBroken}
          labelColor="text-muted"
        />
      </span>

      {/* Both sides at once: who does not see it cannot wait for one to become the other. */}
      <span className="sr-only">
        {t('scene.summary', {
          before: labels.before,
          mistake: t(mistake),
          after: labels.after,
          result,
        })}
      </span>
    </button>
  )
}
