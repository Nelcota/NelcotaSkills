type SectionHeadingProps = {
  id: string
  title: string
  /** The rest of the sentence, in a softer tone. */
  hint: string
}

/** A section title in two tones: the point, then what it means. */
export const SectionHeading = ({ id, title, hint }: SectionHeadingProps) => {
  return (
    <h2
      id={id}
      className="mx-auto max-w-4xl px-5 text-center text-heading text-balance text-text"
    >
      {title} <span className="text-text-muted">{hint}</span>
    </h2>
  )
}
