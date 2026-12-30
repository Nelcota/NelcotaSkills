/** Whether the person asked for less motion: on the computer, or in the settings of the account. */
export const isCalm = () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return true

  return document.querySelector('[data-calm="true"]') !== null
}
