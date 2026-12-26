import { useState } from 'react'
import { useInView } from 'react-intersection-observer'

import { t } from '#shared/i18n'
import { SectionHeading } from '#shared/ui'

import { hasMotion, nextShowcase } from '../showcase.service'
import type { ShowcaseView } from '../showcase.types'
import { ExamplePicker } from './example-picker'
import { NextMedia } from './next-media'
import { PanelControls } from './panel-controls'
import { SideBySide } from './side-by-side'

type ShowcaseSectionProps = {
  showcases: readonly ShowcaseView[]
}

const Title = () => {
  return (
    <SectionHeading
      id="showcase-title"
      title={t('showcase.title')}
      hint={t('showcase.pageHint')}
    />
  )
}

type RequestProps = {
  text: string
}

/** What was asked, as the visitor's own message in a chat. */
const Request = ({ text }: RequestProps) => {
  return (
    <figure className="flex flex-col gap-1.5 self-end rounded-window rounded-br-row bg-raised px-5 py-4 sm:max-w-160">
      <figcaption className="text-note text-text-muted">{t('showcase.youAsked')}</figcaption>

      <blockquote className="text-body text-text">{text}</blockquote>
    </figure>
  )
}

type CaptionProps = {
  text: string | null
}

/** What to look at, and the promise that both results are as they came. */
const Caption = ({ text }: CaptionProps) => {
  return (
    <div className="flex flex-col gap-1 px-3 pb-2 text-center text-balance">
      {text !== null && <p className="text-body text-text-soft">{text}</p>}

      <p className="text-label text-text-muted">{t('showcase.unedited')}</p>
    </div>
  )
}

type PickerRowProps = {
  showcases: readonly ShowcaseView[]
  index: number
  isPlaying: boolean
  /** Playing and on screen. */
  isRunning: boolean
  onChange: (slug: string) => void
  onToggle: () => void
  onDone: () => void
}

/** The examples as pills above the request, with the pause at the end. */
const PickerRow = (props: PickerRowProps) => {
  const { showcases, index, isPlaying, isRunning, onChange, onToggle, onDone } = props

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <ExamplePicker
        showcases={showcases}
        value={showcases[index]?.slug ?? ''}
        onChange={onChange}
        isPlaying={isRunning}
        onDone={onDone}
      />

      {hasMotion(showcases) && (
        <PanelControls
          isPlaying={isPlaying}
          onToggle={onToggle}
        />
      )}
    </div>
  )
}

/**
 * The proof on the skill's page: the request as the visitor's own message, then both results,
 * without and with the skill. With more than one example they take turns on their own while the
 * section is on screen, until paused.
 */
export const ShowcaseSection = ({ showcases }: ShowcaseSectionProps) => {
  // Only the visitor's choices are state; the first example is the default derived below.
  const [slug, setSlug] = useState<string | null>(null)
  const [isPlaying, setIsPlaying] = useState(true)
  // Counted as on screen until the first report says otherwise.
  const panel = useInView({ initialInView: true })

  const index = Math.max(
    0,
    showcases.findIndex((showcase) => showcase.slug === slug),
  )
  const current = showcases[index]

  if (current === undefined) return null

  const isRunning = isPlaying && panel.inView
  // Only while the panel is on screen, where the next example is about to show.
  const upcoming = panel.inView ? nextShowcase(showcases, index) : null
  // Past the last example the choice clears, which falls back to the first one.
  const showNext = () => setSlug(showcases[index + 1]?.slug ?? null)

  return (
    <section
      id="antes-e-depois"
      aria-labelledby="showcase-title"
      className="group/showcase pt-section"
    >
      <Title />

      <div className="tray mt-16 lg:mt-section">
        <div
          ref={panel.ref}
          className="flex flex-col gap-6 rounded-card border border-border bg-card px-2.5 py-4 lg:px-9 lg:py-8"
        >
          <PickerRow
            showcases={showcases}
            index={index}
            isPlaying={isPlaying}
            isRunning={isRunning}
            onChange={setSlug}
            onToggle={() => setIsPlaying(!isPlaying)}
            onDone={showNext}
          />

          <Request text={current.prompt} />

          <SideBySide
            key={current.slug}
            showcase={current}
            isPlaying={isRunning}
          />

          <Caption text={current.caption} />
        </div>
      </div>

      <NextMedia showcase={upcoming} />
    </section>
  )
}
