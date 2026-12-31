import type { ReactNode } from 'react'

import { Icon } from '#shared/ui'

type SummaryTileProps = {
  title: string
  aside: ReactNode
  action?: ReactNode
  className?: string
  children: ReactNode
}

/** One fact at a glance, with its button at the foot. Three of them share a block. */
export const SummaryTile = ({
  title,
  aside,
  action,
  className = '',
  children,
}: SummaryTileProps) => {
  return (
    <div className={`flex min-w-0 flex-col gap-5 p-6 ${className}`}>
      <dt className="flex min-h-7 items-center justify-between gap-x-3 gap-y-1 text-muted max-md:flex-wrap">
        {title}
        {aside}
      </dt>

      <dd className="text-task">{children}</dd>
      {action !== undefined && <dd className="mt-auto">{action}</dd>}
    </div>
  )
}

type TileIconProps = {
  name: 'calendar' | 'card' | 'qr' | 'receipt'
}

export const TileIcon = ({ name }: TileIconProps) => {
  return (
    <Icon
      name={name}
      className="size-5 shrink-0"
    />
  )
}
