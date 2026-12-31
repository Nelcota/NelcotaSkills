import { useEffect, useState } from 'react'

/** Counts the seconds left until something may be done again. */
export const useCountdown = (seconds: number) => {
  const [left, setLeft] = useState(seconds)

  useEffect(() => {
    if (left <= 0) return undefined

    const timer = setTimeout(() => setLeft((current) => current - 1), 1000)

    return () => clearTimeout(timer)
  }, [left])

  return { left, restart: () => setLeft(seconds) }
}
