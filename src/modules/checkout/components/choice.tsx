import type { ReactNode } from 'react'

type ChoiceProps = {
  /** The group of radio buttons it belongs to. */
  name: string
  isChosen: boolean
  onChoose: () => void
  className: string
  children: ReactNode
}

/** One option of a choice: the whole box is the radio button, so the arrows of the keyboard work. */
export const Choice = ({ name, isChosen, onChoose, className, children }: ChoiceProps) => {
  return (
    <label
      className={`relative cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-info ${className} ${isChosen ? 'bg-selected!' : 'hover:bg-raised'}`}
    >
      <input
        type="radio"
        name={name}
        checked={isChosen}
        onChange={onChoose}
        className="sr-only"
      />

      {children}
    </label>
  )
}
