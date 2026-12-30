type TaskTitleProps = {
  children: string
}

const focusOnMount = (title: HTMLHeadingElement | null) => title?.focus()

/** The title of a task that opens inside the plan: the focus starts there. */
export const TaskTitle = ({ children }: TaskTitleProps) => {
  return (
    <h2
      ref={focusOnMount}
      tabIndex={-1}
      data-landing=""
      className="text-subheading"
    >
      {children}
    </h2>
  )
}
