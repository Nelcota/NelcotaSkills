import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { MARK, SceneWindow, Swap } from './scene-parts'

const CHIP =
  'rounded-pill border px-3.5 py-1.5 whitespace-nowrap transition-colors duration-300'

const CHOSEN = 'border-button bg-button text-on-primary'

const PLAIN = 'border-border-strong text-text-soft'

/** Coming back to a list, the filter fell on "Todas"; then it is where the visitor left it. */
export const BackScene = () => {
  return (
    <SceneWindow>
      <p className="flex items-center gap-2 text-text-muted">
        <Icon
          name="previous"
          className="size-4.5"
        />

        {t('scene.backLink')}
      </p>

      <div className="my-5 flex flex-wrap gap-2">
        <span
          className={`${CHIP} ${CHOSEN} group-data-fixed/scene:border-border-strong group-data-fixed/scene:bg-surface group-data-fixed/scene:text-text-soft`}
        >
          {t('scene.backAll')}
        </span>

        <span className={`${CHIP} ${PLAIN}`}>{t('scene.backRoom')}</span>

        <span
          className={`${CHIP} ${PLAIN} ${MARK} group-data-fixed/scene:border-button group-data-fixed/scene:bg-button group-data-fixed/scene:text-on-primary`}
        >
          {t('scene.backKitchen')}
        </span>
      </div>

      <Swap
        className="border-t border-line pt-4 text-text-muted"
        before={t('scene.backCountOff')}
        after={t('scene.backCountOn')}
      />
    </SceneWindow>
  )
}

const TAGS = [
  { text: 'scene.tagFragile', count: 'scene.tagFragileCount' },
  { text: 'scene.tagGift', count: 'scene.tagGiftCount' },
] as const

/** A label with a typo and no way to fix it; then a rename that reaches every order. */
export const RenameScene = () => {
  const action =
    'text-text underline decoration-text-muted underline-offset-4 opacity-0 transition-opacity duration-300 group-data-fixed/scene:opacity-100'

  return (
    <SceneWindow className="px-5 py-2.5">
      {TAGS.map(({ text, count }) => (
        <p
          key={text}
          className="grid grid-cols-[1.15fr_1fr_auto] items-center gap-1.5 border-b border-line py-3 whitespace-nowrap"
        >
          <span className="justify-self-start rounded-pill bg-raised px-3 py-1">{t(text)}</span>
          <span className="text-text-muted">{t(count)}</span>
          <span className={action}>{t('scene.tagRename')}</span>
        </p>
      ))}

      <p className="grid grid-cols-[1.15fr_1fr_auto] items-center gap-1.5 py-3 whitespace-nowrap">
        <span className={`justify-self-start rounded-pill bg-raised px-3 py-1 ${MARK}`}>
          <Swap
            before={t('scene.tagWrong')}
            after={t('scene.tagRight')}
          />
        </span>

        <span className="text-text-muted">{t('scene.tagCount')}</span>
        <span className={action}>{t('scene.tagRename')}</span>
      </p>
    </SceneWindow>
  )
}

/** The focused filter sits behind the bar at the top; then the page leaves room for it. */
export const FocusScene = () => {
  return (
    <SceneWindow className="relative isolate h-52 overflow-hidden">
      <p className="flex h-17 items-center border-b border-border-strong bg-raised px-5">
        <span className="grow rounded-pill border border-border-strong bg-surface px-4 py-2 text-text-muted">
          {t('scene.focusSearch')}
        </span>
      </p>

      <div className="absolute inset-x-0 top-24 -z-1 px-5 transition-[translate] duration-500 ease-in-out not-group-data-fixed/scene:-translate-y-14">
        <div className="flex gap-3">
          <span className={`${CHIP} ${CHOSEN} ${MARK}`}>{t('scene.focusAll')}</span>

          <span className={`${CHIP} ${PLAIN}`}>{t('scene.focusSent')}</span>
        </div>

        <div className="mt-6 grid gap-3">
          <span className="h-2.5 w-1/2 rounded-pill bg-border-strong" />
          <span className="h-2 w-3/4 rounded-pill bg-raised" />
          <span className="h-2 w-2/3 rounded-pill bg-raised" />
        </div>
      </div>
    </SceneWindow>
  )
}

const FIELD = 'rounded-field border border-border-strong bg-bg px-3.5 py-2.5'

/** The browser fills every field of an address but one; then that one too. */
export const FormScene = () => {
  return (
    <SceneWindow className="grid grid-cols-[1fr_2fr] gap-x-3 gap-y-4 p-5">
      <p className="col-span-2">
        <span className="mb-1.5 block text-note text-text-muted">{t('scene.formStreet')}</span>
        <span className={`block ${FIELD}`}>{t('scene.formStreetValue')}</span>
      </p>

      <p>
        <span className="mb-1.5 block text-note text-text-muted">{t('scene.formNumber')}</span>
        <span className={`block ${FIELD}`}>{t('scene.formNumberValue')}</span>
      </p>

      <p>
        <span className="mb-1.5 block text-note text-text-muted">{t('scene.formUnit')}</span>

        <Swap
          className={`${FIELD} ${MARK}`}
          before={<span className="text-text-muted">{t('scene.formUnitEmpty')}</span>}
          after={t('scene.formUnitValue')}
        />
      </p>
    </SceneWindow>
  )
}
