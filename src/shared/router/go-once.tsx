import { type ReactNode, useState } from 'react'

type GoOnceProps = {
  /** A `<Navigate>`. */
  children: ReactNode
}

/**
 * Keeps the first `<Navigate>` it gets. Navigate goes again whenever its props are new, and the page
 * that draws it does so at each change of the address: without this the two never stop.
 */
export const GoOnce = ({ children }: GoOnceProps) => {
  const [door] = useState(() => children)

  return door
}
