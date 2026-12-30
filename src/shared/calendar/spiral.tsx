const RINGS = Array.from({ length: 11 }, (_, index) => index)

/** The rings that hold the sheets of a desk calendar. */
export const Spiral = () => {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-x-6 -top-3 flex justify-between"
    >
      {RINGS.map((index) => (
        <span
          key={index}
          className="spiral-ring"
        />
      ))}
    </span>
  )
}
