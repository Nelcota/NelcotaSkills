import { type ReactNode, useEffect, useRef } from 'react'

type OpenBlockProps = {
  /** Said as the focus arrives. */
  label: string
  children: ReactNode
}

/** What a button of the page opened under it. The focus comes along, so nobody has to look for it. */
export const OpenBlock = ({ label, children }: OpenBlockProps) => {
  const block = useRef<HTMLFieldSetElement>(null)

  useEffect(() => {
    block.current?.focus()
  }, [])

  return (
    <fieldset
      ref={block}
      tabIndex={-1}
      aria-label={label}
      className="mt-5 min-w-0 animate-enter rounded-box bg-lift p-5 outline-none"
    >
      {children}
    </fieldset>
  )
}
