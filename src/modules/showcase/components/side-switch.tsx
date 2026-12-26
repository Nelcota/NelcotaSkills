import { t } from '#shared/i18n'

import type { ViewerSide } from '../showcase.types'

type SideSwitchProps = {
  /** What the switch changes, for who cannot see it. */
  label: string
  side: ViewerSide
  onSide: (side: ViewerSide) => void
}

const SIDES: readonly ViewerSide[] = ['before', 'after']

/** Flips between the result without and with the skill, in place. */
export const SideSwitch = ({ label, side, onSide }: SideSwitchProps) => {
  return (
    <fieldset className="flex shrink-0 rounded-pill border border-border-strong bg-card p-1">
      <legend className="sr-only">{label}</legend>

      {SIDES.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === side}
          onClick={() => onSide(option)}
          data-after={option === 'after'}
          className="h-9 press rounded-pill px-4 text-label font-medium whitespace-nowrap text-text-muted hover:text-text aria-pressed:bg-border-strong aria-pressed:text-text data-[after=true]:aria-pressed:bg-mint data-[after=true]:aria-pressed:text-on-mint"
        >
          {t(option === 'after' ? 'showcase.with' : 'showcase.without')}
        </button>
      ))}
    </fieldset>
  )
}
