import { Logo } from '#shared/ui'

/** A small card with the mark, for the title of the subscription. */
export const SubscriberCard = () => {
  return (
    <span className="translate-y-[-0.16em]">
      <span className="act-deal tile relative grid aspect-[1.4] h-[0.74em] place-items-center overflow-hidden rounded-check">
        <Logo className="size-[0.42em]" />
      </span>
    </span>
  )
}
