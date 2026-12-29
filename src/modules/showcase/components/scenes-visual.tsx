import { t } from '#shared/i18n'

import { SceneTag, SceneWindow, Swap } from './scene-parts'

const SLIDE = 'transition-[translate] duration-500 ease-in-out'

/** The title of a table starts before its column, then slides onto the line. */
export const AlignScene = () => {
  return (
    <SceneWindow className="relative px-7 pt-6 pb-5">
      <span className="absolute inset-y-0 left-7 border-l border-dashed border-error transition-colors duration-300 group-data-fixed/scene:border-mint" />

      <SceneTag className="absolute -top-3 left-4">
        <Swap
          before={t('scene.alignOff')}
          after={t('scene.alignOn')}
        />
      </SceneTag>

      {/* Twice the real 4 px: the picture is a close-up. */}
      <p
        className={`-translate-x-2 pb-4 text-subtitle font-medium text-text group-data-fixed/scene:translate-x-0 ${SLIDE}`}
      >
        {t('scene.alignTitle')}
      </p>

      {(['alignRowOne', 'alignRowTwo', 'alignRowThree'] as const).map((row) => (
        <p
          key={row}
          className="flex justify-between border-t border-line py-2.5"
        >
          {t(`scene.${row}`)}

          <span className="h-2 w-14 self-center rounded-pill bg-border-strong" />
        </p>
      ))}
    </SceneWindow>
  )
}

/** Where each row of the menu starts before the skill: none on the same line. */
const MENU_ROWS = [
  { text: 'scene.menuInbox', count: '12', offset: '-translate-x-1', nudge: '-translate-x-2' },
  { text: 'scene.menuTasks', count: '3', offset: 'translate-x-1.5', nudge: 'translate-x-1' },
  { text: 'scene.menuCalendar', count: null, offset: '-translate-x-1.5', nudge: '' },
  { text: 'scene.menuReports', count: null, offset: 'translate-x-1.5', nudge: '' },
] as const

/** Every row of a side menu starts somewhere else, then they all find the same line. */
export const SidebarScene = () => {
  return (
    <SceneWindow className="relative grid grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <SceneTag className="absolute -top-3 left-5">
        <Swap
          before={t('scene.sidebarOff')}
          after={t('scene.sidebarOn')}
        />
      </SceneTag>

      <ul className="grid gap-1 border-line px-5 py-6 md:border-r">
        {MENU_ROWS.map(({ text, count, offset, nudge }) => (
          <li
            key={text}
            className="flex h-9 items-center gap-3"
          >
            <span
              className={`size-4 shrink-0 rounded-[0.25rem] border border-text-muted ${offset} group-data-fixed/scene:translate-x-0 ${SLIDE}`}
            />

            <span className="truncate">{t(text)}</span>

            <span
              className={`ml-auto text-note text-text-muted ${nudge} group-data-fixed/scene:translate-x-0 ${SLIDE}`}
            >
              {count}
            </span>
          </li>
        ))}
      </ul>

      <div className="grid content-start gap-3 px-5 py-8 max-md:hidden">
        <span className="h-2.5 w-3/4 rounded-pill bg-border-strong" />
        <span className="h-2 w-full rounded-pill bg-raised" />
        <span className="h-2 w-4/5 rounded-pill bg-raised" />
      </div>
    </SceneWindow>
  )
}

/** White words over a pale picture, then over the same picture with a veil behind them. */
export const ContrastScene = () => {
  return (
    <SceneWindow className="relative isolate flex min-h-52 flex-col justify-end overflow-hidden p-6">
      {/* White on this gray is 2.9:1, what the skill read over the photo. */}
      <span className="absolute inset-0 -z-1 bg-text-muted" />
      <span className="absolute -top-10 -right-8 -z-1 size-48 rounded-pill bg-text-soft/40" />
      <span className="absolute inset-0 -z-1 bg-bg/70 opacity-0 transition-opacity duration-500 ease-out group-data-fixed/scene:opacity-100" />

      <SceneTag className="mb-3 self-start">
        <Swap
          before={t('scene.contrastOff')}
          after={t('scene.contrastOn')}
        />
      </SceneTag>

      <p className="text-stat text-balance text-primary">{t('scene.contrastTitle')}</p>
    </SceneWindow>
  )
}
