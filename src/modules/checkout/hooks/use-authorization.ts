import { useState } from 'react'

/** The yes to the charge. It is about one amount, so it falls when the amount changes. */
export const useAuthorization = () => {
  const [isGiven, setIsGiven] = useState(false)
  const [isMissing, setIsMissing] = useState(false)

  const change = (isChecked: boolean) => {
    setIsGiven(isChecked)
    setIsMissing(false)
  }

  const check = () => {
    setIsMissing(!isGiven)

    return isGiven
  }

  return { isGiven, isMissing, change, check }
}
