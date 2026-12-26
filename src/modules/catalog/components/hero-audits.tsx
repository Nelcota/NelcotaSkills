import { useMemo, useState } from 'react'

import { AuditTable, PanelControls } from '#modules/showcase'
import { t } from '#shared/i18n'
import { Icon, PanelBackdrop } from '#shared/ui'

import type { AuditScene } from '../catalog.types'
import { useAuditScenes } from '../hooks/use-audit-scenes'

type HeroAuditsProps = {
  scenes: readonly AuditScene[]
}

type NeighborsProps = {
  scene: AuditScene
}

/** The skill at work and the others of its category, on a card over the table. */
const Neighbors = ({ scene }: NeighborsProps) => {
  return (
    <div
      aria-hidden="true"
      className="absolute top-50 left-[49.2%] z-2 w-69 rounded-window border border-border-strong bg-surface px-8.5 pt-7.5 pb-7 shadow-float max-xl:hidden"
    >
      <p className="mb-3 text-body text-text-muted">
        {scene.category ?? t('catalog.otherCategory')}
      </p>

      <ul>
        {scene.neighbors.map(({ name, icon }) => (
          <li
            key={name}
            className={`flex h-10 items-center gap-3 text-headline transition-colors ${name === scene.name ? 'text-text' : 'text-text-muted'}`}
          >
            <Icon
              name={icon ?? 'folder'}
              className="size-5"
            />

            {name}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Real audits taking turns: each row starts open, and the skill closes it. */
export const HeroAudits = ({ scenes }: HeroAuditsProps) => {
  const [isPlaying, setIsPlaying] = useState(true)
  const rowCounts = useMemo(() => scenes.map(({ audit }) => audit.rows.length), [scenes])
  const frame = useAuditScenes(rowCounts, isPlaying)

  const scene = scenes[frame.scene]

  if (scene === undefined) return null

  return (
    <>
      <PanelBackdrop />

      <Neighbors scene={scene} />

      <div className="relative max-lg:mt-11 lg:max-xl:absolute lg:max-xl:top-40 lg:max-xl:right-gutter lg:max-xl:left-[55%] xl:absolute xl:top-34 xl:right-gutter xl:left-[calc(53%+2.375rem)]">
        <AuditTable
          name={scene.name}
          audit={scene.audit}
          fixed={frame.fixed}
        />

        <div className="flex min-h-11 items-center justify-between gap-4 pl-3 text-note text-text-muted">
          <p>{t('showcase.auditOf', { name: scene.name })}</p>

          <PanelControls
            isPlaying={isPlaying}
            onToggle={() => setIsPlaying(!isPlaying)}
          />
        </div>
      </div>
    </>
  )
}
