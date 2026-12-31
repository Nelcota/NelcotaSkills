import type { ReactNode } from 'react'

import { CheckMark } from '#shared/ui'

type Choice<Value extends string> = {
  value: Value
  title: string
  text: string
  icon?: ReactNode
}

type ChoiceListProps<Value extends string> = {
  /** What is being chosen, for screen readers, and the name of the group. */
  label: string
  name: string
  choices: readonly Choice<Value>[]
  chosen: Value
  onChoose: (value: Value) => void
}

/** One of a few options, each with what it means. */
export const ChoiceList = <Value extends string>({
  label,
  name,
  choices,
  chosen,
  onChoose,
}: ChoiceListProps<Value>) => {
  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="sr-only">{label}</legend>

      {choices.map(({ value, title, text, icon }) => (
        <label
          key={value}
          htmlFor={`${name}-${value}`}
          className="group flex min-h-19 items-center gap-4 rounded-box well px-5 py-3.5 outline-info has-focus-visible:outline-3"
        >
          <input
            id={`${name}-${value}`}
            type="radio"
            name={name}
            value={value}
            checked={value === chosen}
            onChange={() => onChoose(value)}
            aria-labelledby={`${name}-${value}-title`}
            aria-describedby={`${name}-${value}-text`}
            className="sr-only"
          />

          {icon}

          <span className="flex-1">
            <b
              id={`${name}-${value}-title`}
              className="block font-semibold"
            >
              {title}
            </b>

            <span
              id={`${name}-${value}-text`}
              className="block text-note text-muted group-has-checked:text-info"
            >
              {text}
            </span>
          </span>

          <CheckMark isChecked={value === chosen} />
        </label>
      ))}
    </fieldset>
  )
}
