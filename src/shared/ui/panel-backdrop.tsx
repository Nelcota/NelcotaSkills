/** The panel behind the right half of the top of a page. The top places it: it must be `relative`. */
export const PanelBackdrop = () => {
  return (
    <div
      aria-hidden="true"
      className="absolute top-24.5 right-0 bottom-0 left-[53%] rounded-tl-card border-t border-l border-border bg-radial-[at_0%_0%] from-raised to-bg to-75% mask-r-from-70% max-xl:hidden"
    />
  )
}
