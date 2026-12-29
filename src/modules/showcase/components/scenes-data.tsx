import { t } from '#shared/i18n'

import { MARK, SceneWindow, Swap } from './scene-parts'

/** A real name does not fit and is cut; then it wraps and reads whole. */
export const CutScene = () => {
  return (
    <SceneWindow className="max-w-84 p-5">
      <p className="flex justify-between border-b border-line pb-3.5 text-text-muted">
        <span className="text-text">{t('scene.cutTitle')}</span>
        {t('scene.cutCount')}
      </p>

      <div className="flex items-start gap-3.5 pt-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-pill bg-raised text-note">
          {t('scene.cutInitials')}
        </span>

        <div className="min-w-0 grow">
          <Swap
            className={`-mx-2 -my-1 rounded-row px-2 py-1 font-medium text-text *:min-w-0 ${MARK}`}
            before={<span className="block w-32 truncate">{t('scene.cutName')}</span>}
            after={t('scene.cutName')}
          />

          <p className="mt-3 text-text-muted">{t('scene.cutPrice')}</p>
        </div>
      </div>
    </SceneWindow>
  )
}

const TYPED = ['v', 'e', 'l', 'a'] as const

const CELLS = Array.from({ length: 48 }, (_, index) => `cell-${index}`)

/** The four keys were pressed and the field shows one letter; then all of them. */
export const ListScene = () => {
  return (
    <SceneWindow>
      <div className="flex items-center gap-3.5">
        <Swap
          className={`grow rounded-field border border-border-strong bg-bg px-3.5 py-2.5 text-text ${MARK}`}
          before={TYPED[0]}
          after={TYPED.join('')}
        />

        <Swap
          className="text-right text-text-muted tabular-nums"
          before={t('scene.listAll')}
          after={t('scene.listSome')}
        />
      </div>

      <p className="mt-4 flex items-center gap-2 text-text-muted">
        {t('scene.listTyped')}

        {TYPED.map((letter) => (
          <kbd
            key={letter}
            className="grid size-7 place-items-center rounded-row border border-border-strong bg-raised font-mono text-note text-text"
          >
            {letter}
          </kbd>
        ))}
      </p>

      {/* Every piece drawn at once, then only the ones in sight. */}
      <div className="mt-5 grid grid-cols-12 gap-1.5">
        {CELLS.map((cell, index) => (
          <span
            key={cell}
            className={`h-4 rounded-row bg-border-strong transition-opacity duration-300 ${index < 12 ? '' : 'group-data-fixed/scene:opacity-20'}`}
          />
        ))}
      </div>
    </SceneWindow>
  )
}

const BARS = ['h-2', 'h-3', 'h-4', 'h-5'] as const

const NOTE =
  'flex justify-between gap-3 rounded-row border border-border-strong bg-bg px-3.5 py-2.5'

/** The signal dropped while a note was being saved and it was saved twice; then only once. */
export const SignalScene = () => {
  return (
    <SceneWindow className="max-w-84 p-5">
      <div className="flex items-center justify-between border-b border-line pb-3.5 text-text">
        {t('scene.signalTitle')}

        <span className="flex items-end gap-1">
          {BARS.map((height, index) => (
            <span
              key={height}
              className={`w-1.5 rounded-pill ${height} ${index === 0 ? 'bg-text-soft' : 'bg-border-strong'}`}
            />
          ))}
        </span>
      </div>

      <div className="grid gap-2.5 pt-4">
        <p className={NOTE}>
          <span className="text-text">{t('scene.signalNote')}</span>
          <span className="text-text-muted tabular-nums">{t('scene.signalFirst')}</span>
        </p>

        <p
          className={`${NOTE} ${MARK} transition-[outline-color,opacity] group-data-fixed/scene:opacity-0`}
        >
          <span className="text-text">{t('scene.signalNote')}</span>
          <span className="text-text-muted tabular-nums">{t('scene.signalSecond')}</span>
        </p>
      </div>
    </SceneWindow>
  )
}
