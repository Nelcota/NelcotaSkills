/**
 * After a refused form, takes the person to the first field to fix, once it is marked. A field
 * hidden at this width refuses the focus, so the next one is tried.
 */
export const focusFirstError = (form: HTMLElement | null) => {
  requestAnimationFrame(() => {
    const fields = form?.querySelectorAll<HTMLElement>('[aria-invalid="true"]') ?? []

    for (const field of fields) {
      field.focus()

      if (document.activeElement === field) return
    }
  })
}

/** When the block shows its next step, starts it from the top and tells screen readers. */
export const focusTitle = () => {
  requestAnimationFrame(() => {
    const title = document.querySelector<HTMLElement>('main h1')

    if (title === null) return

    title.setAttribute('tabindex', '-1')
    title.setAttribute('data-landing', '')
    title.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'instant' })
  })
}

/**
 * What was pressed left the page with its item: the focus goes to the one that took its place, or
 * to the last. A focus that is still somewhere stays there.
 */
export const focusNeighbor = (find: () => ArrayLike<HTMLElement>, index: number) => {
  requestAnimationFrame(() => {
    if (document.activeElement !== null && document.activeElement !== document.body) return

    const items = Array.from(find())

    ;(items[index] ?? items.at(-1))?.focus()
  })
}
