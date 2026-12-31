type RailTipProps = {
  children: string
}

/** The name of an item that shows only a picture. It is also what a screen reader says. */
export const RailTip = ({ children }: RailTipProps) => {
  return (
    <span className="pointer-events-none absolute left-full ml-3 rounded-row bg-light px-3 py-1.5 text-note whitespace-nowrap text-ink opacity-0 transition-opacity group-hover:opacity-100 group-hover:delay-300 group-focus-visible:opacity-100">
      {children}
    </span>
  )
}
