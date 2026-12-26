type NotchHeadingProps = {
  id: string
  title: string
  /** Where the notch hangs from, when it is not the tray itself. */
  className?: string
}

/** The title of a section, as a label that grows out of the tray under it. */
export const NotchHeading = ({ id, title, className = '' }: NotchHeadingProps) => {
  return (
    <h2
      id={id}
      className={`notch text-body text-text-muted ${className}`}
    >
      {title}
    </h2>
  )
}
