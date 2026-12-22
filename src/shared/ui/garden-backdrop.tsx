import { backgroundOf, GARDEN_FAINT_IMAGE } from '#shared/illustration'

/**
 * The garden with the seated scholar, mirrored so he faces left, faint behind the lower sections
 * of a page. It fades in at the top and out at the bottom so it reads as atmosphere, not a picture.
 *
 * It hangs from the bottom of the page, so the browser must not hold on to it (overflow-anchor) when
 * a list above grows: it would scroll the visitor down to the end of that list.
 */
export const GardenBackdrop = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden mask-t-from-[calc(100%-16rem)] mask-b-from-75% [overflow-anchor:none]"
    >
      <div
        style={backgroundOf(GARDEN_FAINT_IMAGE)}
        className="absolute bottom-0 left-0 aspect-2/1 w-[max(120vw,80rem)] -scale-x-100 mask-t-from-80% mask-b-from-85% bg-cover bg-center opacity-10"
      />
    </div>
  )
}
