import { t, type TranslationKey } from '#shared/i18n'
import { SectionHeading } from '#shared/ui'

import { useTabs } from '../hooks/use-tabs'
import { InstallWindow, STEP_COUNT } from './install-window'

type Step = {
  title: TranslationKey
  body: TranslationKey
}

const STEPS: readonly Step[] = [
  { title: 'howTo.step1Title', body: 'howTo.step1Body' },
  { title: 'howTo.step2Title', body: 'howTo.step2Body' },
  { title: 'howTo.step3Title', body: 'howTo.step3Body' },
]

const stepTabId = (index: number) => `install-step-${index + 1}`

type StepMarkerProps = {
  number: number
  isDone: boolean
}

/** The step number: filled when active, outlined in mint once the visitor has moved past it. */
const StepMarker = ({ number, isDone }: StepMarkerProps) => {
  if (isDone) {
    return (
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-mint-edge font-mono text-note text-mint">
        {number}
      </span>
    )
  }

  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border-strong font-mono text-note text-text-muted transition-colors group-aria-selected:border-mint group-aria-selected:bg-mint group-aria-selected:text-bg">
      {number}
    </span>
  )
}

type StepListProps = {
  tabs: ReturnType<typeof useTabs>
}

/** The steps as vertical tabs: picking one plays its scene in the window. */
const StepList = ({ tabs }: StepListProps) => {
  return (
    <div
      role="tablist"
      aria-label={t('howTo.stepsLabel')}
      aria-orientation="vertical"
      className="flex flex-col gap-1"
    >
      {STEPS.map((step, index) => (
        <button
          key={step.title}
          ref={tabs.register(index)}
          id={stepTabId(index)}
          type="button"
          role="tab"
          aria-selected={index === tabs.selected}
          aria-controls="install-stage"
          tabIndex={index === tabs.selected ? 0 : -1}
          onClick={() => tabs.setSelected(index)}
          onKeyDown={tabs.onKeyDown}
          className="group flex w-full gap-4 rounded-card p-4 text-left transition-colors hover:bg-tint aria-selected:bg-tint"
        >
          <StepMarker
            number={index + 1}
            isDone={index < tabs.selected}
          />

          <span className="flex flex-col pt-1">
            <span className="text-headline text-text">{t(step.title)}</span>

            {/* Below lg only the chosen step shows its text, opening from zero height instead of jumping. */}
            <span className="invisible mt-0 grid grid-rows-[0fr] text-body text-text-muted opacity-0 transition-[grid-template-rows,margin-top,opacity,visibility,color] duration-200 ease-out group-aria-selected:visible group-aria-selected:mt-1.5 group-aria-selected:grid-rows-[1fr] group-aria-selected:text-text-soft group-aria-selected:opacity-100 lg:visible lg:mt-1.5 lg:grid-rows-[1fr] lg:opacity-100">
              <span className="overflow-hidden">{t(step.body)}</span>
            </span>
          </span>
        </button>
      ))}
    </div>
  )
}

export const HowTo = () => {
  const tabs = useTabs(STEP_COUNT)

  return (
    <section
      id="como-usar"
      aria-labelledby="how-to-title"
      className="mx-auto max-w-page scroll-mt-6 px-6 pt-32"
    >
      <SectionHeading
        id="how-to-title"
        title={t('howTo.title')}
        hint={t('howTo.hint')}
      />

      <div className="mt-12 rounded-frame border border-edge bg-tint p-2 shadow-window backdrop-blur-md">
        <div className="grid gap-6 rounded-window border border-border bg-card p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-8">
          <StepList tabs={tabs} />

          <div
            id="install-stage"
            role="tabpanel"
            aria-labelledby={stepTabId(tabs.selected)}
            className="min-w-0"
          >
            <InstallWindow
              step={tabs.selected}
              onStepChange={tabs.setSelected}
            />
          </div>
        </div>
      </div>
    </section>
  )
}
