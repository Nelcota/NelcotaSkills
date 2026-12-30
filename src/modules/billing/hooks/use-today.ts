import { useState } from 'react'

import { toDay, useSession } from '#shared/backend'

/** The day it is for the server. Until it answers, the day in the browser when the page opened. */
export const useToday = () => {
  const session = useSession()
  const [browserDay] = useState(() => toDay(new Date()))

  return session?.today ?? browserDay
}
