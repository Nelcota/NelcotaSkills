import type { ComponentType } from 'react'

import type { SkillFinding, SkillScene } from '#contract'
import { t } from '#shared/i18n'

import { useFindingSide } from '../hooks/use-finding-side'
import { Swap } from './scene-parts'
import { RewriteScene, SpreadScene, TypesScene } from './scenes-code'
import { CutScene, ListScene, SignalScene } from './scenes-data'
import { FoldScene } from './scenes-menu'
import { BackScene, FocusScene, FormScene, RenameScene } from './scenes-use'
import { AlignScene, ContrastScene, SidebarScene } from './scenes-visual'
import { SideSwitch } from './side-switch'

const SCENES = {
  align: AlignScene,
  back: BackScene,
  contrast: ContrastScene,
  cut: CutScene,
  focus: FocusScene,
  fold: FoldScene,
  form: FormScene,
  list: ListScene,
  rename: RenameScene,
  rewrite: RewriteScene,
  sidebar: SidebarScene,
  signal: SignalScene,
  spread: SpreadScene,
  types: TypesScene,
} as const satisfies Record<SkillScene, ComponentType>

type FindingStageProps = {
  finding: SkillFinding
}

/** What a skill finds, acted out: the miss, then the same thing put right, and a switch for both. */
export const FindingStage = ({ finding }: FindingStageProps) => {
  const { ref, side, pick } = useFindingSide()

  const Scene = SCENES[finding.scene]
  const isFixed = side === 'after'

  return (
    <div
      ref={ref}
      data-fixed={isFixed || undefined}
      className="group/scene relative isolate flex h-full min-h-100 flex-col overflow-hidden rounded-window bg-bg lg:min-h-113"
    >
      <span
        aria-hidden="true"
        className="grain absolute -top-3/5 left-1/2 -z-1 aspect-square w-6/5 -translate-x-1/2 halo opacity-35"
      />

      {/* Keeps the grain away from the words at the foot. */}
      <span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 -z-1 h-1/2 bg-linear-to-t from-bg from-40% to-transparent"
      />

      {/* A drawing: the words under it say the same. */}
      <div
        aria-hidden="true"
        className="grid grow grid-cols-[minmax(0,1fr)] place-items-center px-4 pt-7 pb-3 md:px-8"
      >
        <Scene />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 p-4 md:px-6 md:pb-5">
        <p className="text-label">
          <span className="block text-text-muted">{finding.item}</span>

          <span className="sr-only">{isFixed ? finding.after : finding.before}</span>

          <span
            aria-hidden="true"
            className="font-mono font-medium text-error transition-colors duration-300 group-data-fixed/scene:text-mint"
          >
            <Swap
              before={finding.before}
              after={finding.after}
            />
          </span>
        </p>

        <SideSwitch
          label={t('showcase.viewerSides')}
          side={side}
          onSide={pick}
        />
      </div>
    </div>
  )
}
