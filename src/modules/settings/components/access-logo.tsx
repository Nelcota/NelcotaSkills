import type { Access } from '#shared/backend'
import { BrandLogo, Icon } from '#shared/ui'

const BROWSERS = {
  chrome: '/brands/chrome.webp',
  edge: '/brands/edge.webp',
  firefox: '/brands/firefox.svg',
  safari: '/brands/safari.svg',
} as const satisfies Record<NonNullable<Access['browser']>, string>

const SYSTEMS = {
  android: '/brands/android.svg',
  apple: '/brands/apple.svg',
  windows: '/brands/windows.svg',
} as const satisfies Record<NonNullable<Access['system']>, string>

type AccessLogoProps = {
  access: Access
}

/** The browser, with the system it runs on at its corner. The name beside it says both. */
export const AccessLogo = ({ access }: AccessLogoProps) => {
  const { browser, system, isPhone } = access

  return (
    <span className="relative grid size-11 shrink-0 place-items-center rounded-row bg-lift">
      {browser === null ? (
        <Icon
          name={isPhone ? 'phone' : 'computer'}
          className="size-5.5 text-muted"
        />
      ) : (
        <BrandLogo
          logo={BROWSERS[browser]}
          className="size-6.5"
        />
      )}

      {system !== null && (
        <span className="absolute -right-1.5 -bottom-1.5 grid size-5.5 place-items-center rounded-pill bg-raised">
          <BrandLogo
            logo={SYSTEMS[system]}
            className="size-3.5"
          />
        </span>
      )}
    </span>
  )
}
