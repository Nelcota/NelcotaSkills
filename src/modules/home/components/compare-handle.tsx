import type { KeyboardEvent, RefObject } from 'react'

import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

type CompareHandleProps = {
  position: number
  labels: { before: string; after: string }
  handle: RefObject<HTMLInputElement | null>
  onChange: (position: number) => void
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
}

// Each label rides beside the line, and hides once its side is too narrow to hold it.
const LABEL =
  'absolute bottom-2.5 rounded-pill bg-ink px-3 py-1.5 text-note font-medium whitespace-nowrap text-light opacity-0 ring-1 ring-edge-strong transition-opacity duration-150 @min-[9.5rem]:opacity-100 lg:bottom-3.5 lg:px-3.5'

/** The round button on the line. It shows the focus of the slider before it. */
const Knob = () => {
  return (
    <span className="absolute top-1/2 left-1/2 flex size-11 -translate-1/2 items-center justify-center rounded-pill bg-light text-ink ring-2 ring-ink outline-buy peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3">
      <Icon
        name="left"
        className="-mr-0.5 size-4.5"
      />

      <Icon
        name="chevron"
        className="-ml-0.5 size-4.5"
      />
    </span>
  )
}

/**
 * The line between the sides, with the name of each one beside it. The picture follows the pointer;
 * the slider in here is for the keyboard and for screen readers.
 */
export const CompareHandle = ({
  position,
  labels,
  handle,
  onChange,
  onKeyDown,
}: CompareHandleProps) => {
  const percent = Math.round(position)

  return (
    <div className="pointer-events-none absolute inset-0 z-2">
      <div
        style={{ width: `${position}%` }}
        className="@container absolute inset-y-0 left-0"
      >
        <span className={`left-2.5 lg:left-3.5 ${LABEL}`}>{labels.after}</span>
      </div>

      <div
        style={{ width: `${100 - position}%` }}
        className="@container absolute inset-y-0 right-0"
      >
        <span className={`right-2.5 lg:right-3.5 ${LABEL}`}>{labels.before}</span>
      </div>

      <div
        style={{ left: `${position}%` }}
        className="absolute inset-y-0 w-0.75 -translate-x-1/2 bg-light ring-1 ring-ink"
      >
        <input
          ref={handle}
          type="range"
          min={0}
          max={100}
          value={percent}
          aria-label={t('home.drag')}
          aria-valuetext={t('home.dragValue', { percent })}
          onChange={(event) => onChange(event.target.valueAsNumber)}
          onKeyDown={onKeyDown}
          className="peer sr-only"
        />

        <Knob />
      </div>
    </div>
  )
}
