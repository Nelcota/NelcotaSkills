const DAYS = [1, 2, 3, 4, 5, 6, 7] as const

/**
 * The seven days of the refund as seven leaves of a calendar, which light up one after the other
 * when the page opens. The text beside them says the same thing, so they are only for the eyes.
 */
export const SevenDays = () => {
  return (
    <div
      aria-hidden="true"
      className="my-3 grid grid-cols-7 gap-1.5 md:gap-2.5 print:hidden"
    >
      {DAYS.map((day) => (
        <span
          key={day}
          className="day-leaf"
        >
          {day}
        </span>
      ))}
    </div>
  )
}
