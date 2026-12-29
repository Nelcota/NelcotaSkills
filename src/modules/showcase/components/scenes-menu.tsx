import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { MARK, SceneWindow } from './scene-parts'

const ROW = 'flex h-9 items-center gap-3 px-3'

/** A menu row whose list stays open however often it is clicked; then the click folds it. */
export const FoldScene = () => {
  return (
    <SceneWindow className="relative h-60 max-w-72 overflow-hidden p-5">
      <p className={`rounded-row bg-raised text-text ${ROW} ${MARK}`}>
        <span className="size-4 shrink-0 rounded-[0.25rem] border border-text-muted" />
        <span className="grow">{t('scene.foldTitle')}</span>

        <Icon
          name="chevron"
          className="size-4 rotate-90 transition-[rotate] duration-300 ease-out group-data-fixed/scene:rotate-0"
        />
      </p>

      <ul className="mt-1 ml-5 border-l border-line pl-3 transition-opacity delay-150 duration-150 ease-out group-data-fixed/scene:opacity-0 group-data-fixed/scene:delay-0">
        {(['foldResearch', 'foldOffers', 'foldAds'] as const).map((row) => (
          <li
            key={row}
            className={ROW}
          >
            {t(`scene.${row}`)}
          </li>
        ))}
      </ul>

      <p
        className={`mt-1 transition-[translate] duration-300 ease-out group-data-fixed/scene:-translate-y-28 group-data-fixed/scene:delay-150 ${ROW}`}
      >
        <span className="size-4 shrink-0 rounded-[0.25rem] border border-text-muted" />
        {t('scene.foldNext')}
      </p>
    </SceneWindow>
  )
}
