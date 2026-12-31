type CheckMarkProps = {
  isChecked: boolean
}

/** The square with a check that marks what was chosen. The control around it carries the state. */
export const CheckMark = ({ isChecked }: CheckMarkProps) => {
  return (
    <span
      aria-hidden="true"
      className={`grid size-5.5 shrink-0 place-items-center rounded-check border-[1.5px] ${isChecked ? 'border-accent bg-accent text-on-accent' : 'border-field-edge'}`}
    >
      {isChecked && (
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-4"
        >
          <path d="M4.5 10.5l3.7 3.7 7.3-8" />
        </svg>
      )}
    </span>
  )
}
