import { useEffect, useRef } from 'react'

export const SKILL_TITLE_ID = 'skill-title'

export const skillLinkId = (name: string) => `open-${name}`

/** Takes the focus to the skill that opened, and back to its place in the list when it closes. */
export const useSkillFocus = (open: string | undefined) => {
  const previous = useRef(open)

  useEffect(() => {
    const last = previous.current

    if (last === open) return

    previous.current = open

    if (open === undefined) {
      document.getElementById(skillLinkId(last ?? ''))?.focus()

      return
    }

    document.getElementById(SKILL_TITLE_ID)?.focus({ preventScroll: true })

    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [open])
}
