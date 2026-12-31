type Segment<Value extends string> = {
  value: Value
  name: string
}

type SegmentsProps<Value extends string> = {
  label: string
  /** The name of the group. */
  name: string
  options: readonly Segment<Value>[]
  chosen: Value
  onChoose: (value: Value) => void
  /** The label is only read aloud, where the page already says what is filtered. */
  isLabelHidden?: boolean
}

/** A few short options side by side, one chosen: the filter of a list. */
export const Segments = <Value extends string>({
  label,
  name,
  options,
  chosen,
  onChoose,
  isLabelHidden = false,
}: SegmentsProps<Value>) => {
  return (
    <fieldset className="min-w-0">
      <legend className={isLabelHidden ? 'sr-only' : 'mb-2 font-semibold'}>{label}</legend>

      <div className="flex min-h-13 w-fit max-w-full flex-wrap items-stretch gap-1 rounded-pill bg-lift p-1.5">
        {options.map((option) => (
          <label
            key={option.value}
            htmlFor={`${name}-${option.value}`}
            className="flex min-h-10 cursor-pointer items-center rounded-pill px-4.5 text-muted outline-info hover:text-text has-checked:bg-accent-tint has-checked:text-text has-focus-visible:outline-3"
          >
            <input
              id={`${name}-${option.value}`}
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === chosen}
              onChange={() => onChoose(option.value)}
              className="sr-only"
            />

            {option.name}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
