import { t, type TranslationKey } from '#shared/i18n'

import { MARK, SceneTag, SceneWindow, Swap } from './scene-parts'

const HAND_WRITTEN = [
  'scene.codeHandOne',
  'scene.codeHandTwo',
  'scene.codeHandThree',
  'scene.codeHandFour',
  'scene.codeHandFive',
] as const

/** A loop written by hand gives way to the one call the installed library already has. */
export const RewriteScene = () => {
  return (
    <SceneWindow className="relative px-5 pt-5 pb-4">
      <p className="mb-4 flex items-center justify-between text-note text-text-muted">
        {t('scene.codeFile')}

        <SceneTag>
          <Swap
            before={t('scene.codeLinesOff')}
            after={t('scene.codeLinesOn')}
          />
        </SceneTag>
      </p>

      <Swap
        className="min-w-0 grid-cols-[minmax(0,1fr)] overflow-hidden mask-r-from-90% font-mono text-note leading-relaxed whitespace-pre"
        before={HAND_WRITTEN.map((line) => (
          <span
            key={line}
            className="block"
          >
            {t(line)}
          </span>
        ))}
        after={<span className="text-mint">{t('scene.codeReady')}</span>}
      />
    </SceneWindow>
  )
}

type FileRowProps = {
  file: TranslationKey
  before: TranslationKey
  /** What the skill's run changed it to. Without it, the file was right all along. */
  after?: TranslationKey
}

const FileRow = ({ file, before, after }: FileRowProps) => {
  const value = 'justify-self-end rounded-row font-mono text-note whitespace-nowrap'

  return (
    <p className="grid grid-cols-[auto_1fr] items-center gap-3 border-b border-line py-3 last:border-0">
      {t(file)}

      {after === undefined && <span className={`${value} text-text-muted`}>{t(before)}</span>}

      {after !== undefined && (
        <Swap
          className={`-mr-2 px-2 text-right text-text ${value} ${MARK}`}
          before={t(before)}
          after={t(after)}
        />
      )}
    </p>
  )
}

/** A limit changed in two files and stayed in two others; then in all four. */
export const SpreadScene = () => {
  return (
    <SceneWindow className="px-5 py-2">
      <FileRow
        file="scene.spreadLimit"
        before="scene.spreadLimitValue"
      />

      <FileRow
        file="scene.spreadMachine"
        before="scene.spreadMachineValue"
      />

      <FileRow
        file="scene.spreadShop"
        before="scene.spreadShopOff"
        after="scene.spreadShopOn"
      />

      <FileRow
        file="scene.spreadCall"
        before="scene.spreadCallOff"
        after="scene.spreadCallOn"
      />
    </SceneWindow>
  )
}

/** The code promises a list and the server sends something else; then the two agree. */
export const TypesScene = () => {
  const code = 'mt-1.5 rounded-field bg-bg px-4 py-3 font-mono text-note text-text'

  return (
    <SceneWindow className="grid gap-5 p-5">
      <div>
        <p className="text-note text-text-muted">{t('scene.typesClaim')}</p>

        <Swap
          className={`${code} ${MARK}`}
          before={t('scene.typesClaimOff')}
          after={t('scene.typesClaimOn')}
        />
      </div>

      <div>
        <p className="text-note text-text-muted">{t('scene.typesReal')}</p>

        <p className={code}>{t('scene.typesRealValue')}</p>
      </div>
    </SceneWindow>
  )
}
