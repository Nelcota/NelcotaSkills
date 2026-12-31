import type { ReactNode } from 'react'

type SettingsSectionProps = {
  title: string
  className?: string
  children: ReactNode
}

/** One subject of the settings, in a block of its own. */
export const SettingsSection = ({ title, className = '', children }: SettingsSectionProps) => {
  return (
    <section className={`tile flex min-w-0 flex-col p-6 ${className}`}>
      <h2 className="mb-5 text-subheading">{title}</h2>
      {children}
    </section>
  )
}
