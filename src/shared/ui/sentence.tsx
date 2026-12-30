import type { ReactNode } from 'react'

type SentenceProps = {
  /** The whole sentence, with the part already in it. */
  text: string
  part: string
  /** How to draw the part, such as a link. In bold when nothing is given. */
  children?: ReactNode
}

/** One sentence of the catalog with a part of it in bold or as a link. */
export const Sentence = ({ text, part, children }: SentenceProps) => {
  const [before = '', ...after] = text.split(part)

  return (
    <>
      {before}

      {children ?? <strong className="font-semibold wrap-anywhere text-text">{part}</strong>}

      {after.join(part)}
    </>
  )
}
