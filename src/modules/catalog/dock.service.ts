/** How much larger the item right under the pointer gets. */
const GROWTH = 0.34

/** How far from the pointer, in px, an item still grows. */
const REACH = 190

/** The size of an item of the dock whose middle is `distance` px from the pointer. */
export const dockScale = (distance: number) => {
  if (Math.abs(distance) >= REACH) return 1

  return 1 + (GROWTH / 2) * (1 + Math.cos((Math.PI * distance) / REACH))
}

/**
 * How far to push what is `distance` px from the pointer, so the items that grew keep their gaps.
 * It is the area under dockScale's extra size: nothing moves right under the pointer, so an item
 * never slides away from it.
 */
export const dockShift = (distance: number) => {
  const near = Math.max(-REACH, Math.min(REACH, distance))

  return (GROWTH / 2) * (near + (REACH / Math.PI) * Math.sin((Math.PI * near) / REACH))
}
