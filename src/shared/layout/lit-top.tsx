import { Blades } from '#shared/ui'

/** The light of the brand behind the header and the promise of an open page. */
export const LitTop = () => {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-x-0 top-0 -z-1 h-190 overflow-hidden print:hidden"
    >
      <Blades isWarm />
    </div>
  )
}
