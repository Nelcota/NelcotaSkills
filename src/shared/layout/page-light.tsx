import { Blades } from '#shared/ui'

/** The light of the brand behind the title of a page. It is gone before the content starts. */
export const PageLight = () => {
  return (
    <div
      aria-hidden="true"
      className="light-top"
    >
      <Blades isWarm />
    </div>
  )
}
