import { installCommand } from '#contract'
import { InstallCommand } from '#modules/install'
import { t } from '#shared/i18n'

import { isTall } from '../showcase.service'
import type { FeaturedShowcase, SideView, ViewerSide } from '../showcase.types'
import { STAGE_SIZES, TALL_STAGE_SIZES } from './media-sizes'
import { SideSwitch } from './side-switch'

type FeaturedStageProps = {
  example: FeaturedShowcase
  side: ViewerSide
  onSide: (side: ViewerSide) => void
}

type AskWindowProps = {
  name: string
  prompt: string
}

/** What was asked, and the command that would have the skill answer it. */
const AskWindow = ({ name, prompt }: AskWindowProps) => {
  return (
    <div className="flex flex-col items-start gap-6 border-border-strong bg-surface p-5 max-xl:rounded-window max-xl:border xl:absolute xl:top-44.5 xl:right-[47%] xl:bottom-0 xl:left-17.5 xl:rounded-tl-window xl:border-t xl:border-l xl:p-7 xl:pr-12">
      <p className="rounded-row bg-raised px-4 py-1.5 font-mono text-note text-text-muted uppercase">
        {t('showcase.youAsked')}
      </p>

      <blockquote className="text-body text-pretty text-text-soft">{prompt}</blockquote>

      <InstallCommand command={installCommand(name)} />
    </div>
  )
}

type PictureProps = {
  view: SideView
  alt: string
  isShown: boolean
}

/** Both pictures stay in place, one on top of the other, so the switch never waits for a file. */
const Picture = ({ view, alt, isShown }: PictureProps) => {
  if (view.kind !== 'image') return null

  const isPhone = isTall(view.size)
  const shape = isPhone
    ? 'mx-auto w-57.5 rounded-t-window xl:w-82.5'
    : 'w-full rounded-field xl:w-[118%] xl:max-w-none xl:rounded-r-none'

  return (
    <img
      src={view.src}
      srcSet={view.srcSet ?? undefined}
      sizes={isPhone ? TALL_STAGE_SIZES : STAGE_SIZES}
      alt={alt}
      aria-hidden={!isShown}
      width={view.size?.width}
      height={view.size?.height}
      loading="lazy"
      decoding="async"
      className={`col-start-1 row-start-1 h-auto border border-border-strong ${shape} ${isShown ? '' : 'invisible'}`}
    />
  )
}

const ResultWindow = ({ example, side, onSide }: FeaturedStageProps) => {
  const { title, before, after } = example.showcase

  return (
    <div className="border-border-strong bg-card p-5 max-xl:rounded-window max-xl:border max-xl:pb-0 xl:absolute xl:top-21.5 xl:right-0 xl:bottom-0 xl:left-[50%] xl:overflow-hidden xl:rounded-tl-window xl:border-t xl:border-l xl:pt-5.5 xl:pr-0 xl:pl-7">
      <div className="mb-5 flex items-center gap-4.5 xl:pr-9">
        <SideSwitch
          label={t('showcase.result')}
          side={side}
          onSide={onSide}
        />

        <p className="truncate text-label text-text-muted max-sm:hidden">{title}</p>
      </div>

      <div className="grid animate-swap grid-cols-1 overflow-hidden max-xl:max-h-120">
        <Picture
          view={before}
          alt={t('showcase.beforeImage', { title })}
          isShown={side === 'before'}
        />

        <Picture
          view={after}
          alt={t('showcase.afterImage', { title })}
          isShown={side === 'after'}
        />
      </div>
    </div>
  )
}

/** The request and the result as two windows on one stage, with the line that says what to see. */
export const FeaturedStage = (props: FeaturedStageProps) => {
  const { name, showcase } = props.example

  return (
    <div className="relative isolate flex flex-col gap-3 p-3 xl:h-190 xl:p-0">
      <div
        aria-hidden="true"
        className="grain absolute inset-0 -z-10 bg-linear-to-bl from-field-edge via-transparent via-45% to-raised"
      />

      <AskWindow
        name={name}
        prompt={showcase.prompt}
      />

      <ResultWindow {...props} />

      <div className="px-3 pt-3 pb-5 text-center xl:absolute xl:inset-x-0 xl:bottom-0 xl:bg-linear-to-t xl:from-card xl:from-45% xl:to-transparent xl:pt-24 xl:pb-9">
        <p className="text-headline text-text">{name}</p>

        <p className="mx-auto max-w-130 text-body text-balance text-text-muted">
          {showcase.caption ?? showcase.title}
        </p>
      </div>
    </div>
  )
}
