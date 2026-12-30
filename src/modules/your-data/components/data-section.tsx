import type { ReactNode } from 'react'

type DataSectionProps = {
  title?: string
  text?: string
  children: ReactNode
}

/** One part of the main block: what it is about and the button that does it. */
export const DataSection = ({ title, text, children }: DataSectionProps) => {
  return (
    <section className="tile flex flex-col p-6">
      {title !== undefined && <h2 className="text-subheading">{title}</h2>}
      {text !== undefined && <p className="mt-2 text-muted">{text}</p>}
      {children}
    </section>
  )
}
