import type { ReactNode } from 'react'

type AsideSectionProps = {
  title: string
  /** Its share of the line, out of five. */
  className?: string
  children: ReactNode
}

/** One subject of the subscription, in a block of its own. */
export const AsideSection = ({ title, className = '', children }: AsideSectionProps) => {
  return (
    <section className={`tile flex min-w-0 flex-col p-6 ${className}`}>
      <h2 className="mb-4 text-subheading">{title}</h2>
      {children}
    </section>
  )
}
