import { t } from '#shared/i18n'

import type { ShowcaseView } from '../showcase.types'

type ExamplePickerProps = {
  showcases: readonly ShowcaseView[]
  value: string
  onChange: (slug: string) => void
  /** Whether the examples are taking turns on their own. */
  isPlaying: boolean
  /** Called when the current example has had its time on screen. */
  onDone: () => void
}

type ProgressProps = {
  isPlaying: boolean
  onDone: () => void
}

/**
 * The current pill's underline fills up while its example is on screen, then hands over. It holds
 * while paused, while the pointer rests on the section or while the focus is inside it, so the
 * example never swaps out from under the keyboard; without motion it is simply full.
 */
const Progress = ({ isPlaying, onDone }: ProgressProps) => {
  const state = isPlaying ? '' : '[animation-play-state:paused]'

  return (
    <span
      aria-hidden="true"
      onAnimationEnd={onDone}
      className={`absolute inset-x-0 bottom-0 h-0.5 origin-left animate-progress bg-mint group-focus-within/showcase:[animation-play-state:paused] group-hover/showcase:[animation-play-state:paused] motion-reduce:animate-none ${state}`}
    />
  )
}

/** The examples as pills above the request. One example needs no picker, only its title. */
export const ExamplePicker = ({
  showcases,
  value,
  onChange,
  isPlaying,
  onDone,
}: ExamplePickerProps) => {
  if (showcases.length === 1) {
    return <h3 className="text-label text-text-muted">{showcases[0]?.title}</h3>
  }

  return (
    <fieldset className="flex min-w-0 scrollbar-none gap-1.5 max-sm:-m-1.5 max-sm:w-[calc(100%+0.75rem)] max-sm:overflow-x-auto max-sm:p-1.5 sm:flex-wrap sm:justify-center">
      <legend className="sr-only">{t('showcase.examples')}</legend>

      {showcases.map((showcase) => (
        <button
          key={showcase.slug}
          type="button"
          aria-pressed={showcase.slug === value}
          onClick={() => onChange(showcase.slug)}
          className="relative h-11 shrink-0 press overflow-hidden rounded-pill border border-border-strong bg-card px-4 text-label whitespace-nowrap text-text-muted hover:text-text aria-pressed:border-mint-edge aria-pressed:bg-mint-tint aria-pressed:text-text"
        >
          {showcase.title}

          {showcase.slug === value && (
            <Progress
              isPlaying={isPlaying}
              onDone={onDone}
            />
          )}
        </button>
      ))}
    </fieldset>
  )
}
