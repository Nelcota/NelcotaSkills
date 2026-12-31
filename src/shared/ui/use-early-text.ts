import { useEffect, useEffectEvent, useRef } from 'react'

type Field = HTMLInputElement | HTMLTextAreaElement

/**
 * Takes what was typed, or filled in by the browser, before the page was ready to hear it. Without
 * this the field shows the text and the form says it is empty.
 */
export const useEarlyText = <Kind extends Field>(
  value: string,
  onChange: (value: string) => void,
) => {
  const field = useRef<Kind>(null)

  const take = useEffectEvent(() => {
    const text = field.current?.value ?? ''

    if (text !== value) onChange(text)
  })

  useEffect(() => take(), [])

  return field
}
